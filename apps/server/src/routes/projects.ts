import { Hono, type Context } from 'hono'
import type { Id } from '@atelier/shared'
import { runDecomposer } from '../agents/decomposer'
import { analyseUsedAd } from '../agents/usedAdAnalyst'
import { newId, now } from '../storage/repositories'
import * as cmd from '../domain/commands'
import { buildView, toSummary } from '../domain/view'
import type { Db, finder, Repository } from '../storage/repositories'
import { agentStream, BadRequestError, parseBody } from './http'
import * as s from './schemas'

/**
 * API REST d'un projet. Toute mutation renvoie la vue complète recalculée :
 * l'interface n'a jamais à recalculer un total ni à deviner un état.
 */
export function projectRoutes(repo: Repository) {
  const respond = async (c: Context, id: Id, fn: (db: Db, find: ReturnType<typeof finder>) => void) =>
    c.json(buildView(await repo.mutate(id, fn)))
  const pid = (c: Context) => c.req.param('id')!

  return (
    new Hono()
      /* ---------- Projets ---------- */
      .get('/', async (c) =>
        c.json((await repo.listProjects()).map(toSummary).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))),
      )
      .post('/', async (c) => {
        const input = await parseBody(c, s.projectSchema)
        return c.json(buildView(await repo.insert((db) => cmd.createProject(db, input))), 201)
      })
      .get('/:id', async (c) => c.json(buildView(await repo.load(pid(c)))))
      .patch('/:id', async (c) => {
        const patch = await parseBody(c, s.projectPatchSchema)
        return respond(c, pid(c), (db) => cmd.patchProject(db, pid(c), patch))
      })
      .delete('/:id', async (c) => {
        await repo.removeProject(pid(c))
        return c.body(null, 204)
      })

      /* ---------- Postes ---------- */
      .post('/:id/packages', async (c) => {
        const input = await parseBody(c, s.packageSchema)
        return respond(c, pid(c), (db) => void cmd.createPackage(db, pid(c), input))
      })
      .put('/:id/packages/:pkg', async (c) => {
        const input = await parseBody(c, s.packageSchema)
        return respond(c, pid(c), (_db, find) => void Object.assign(find.pkg(c.req.param('pkg')), input))
      })
      .post('/:id/packages/:pkg/delete', async (c) => {
        const { moveTo } = await parseBody(c, s.deletePackageSchema)
        return respond(c, pid(c), (db, find) => cmd.deletePackage(db, find, pid(c), c.req.param('pkg'), moveTo))
      })
      .post('/:id/packages/:pkg/merge', async (c) => {
        const { into } = await parseBody(c, s.mergeSchema)
        return respond(c, pid(c), (db, find) => cmd.mergePackages(db, find, pid(c), c.req.param('pkg'), into))
      })
      .post('/:id/packages-order', async (c) => {
        const { ids } = await parseBody(c, s.reorderSchema)
        return respond(c, pid(c), (db) => cmd.reorderPackages(db, pid(c), ids))
      })
      .post('/:id/dependencies', async (c) => {
        const d = await parseBody(c, s.dependencySchema)
        return respond(c, pid(c), (db, find) => void cmd.addDependency(db, find, pid(c), d.fromPackageId, d.toPackageId, d.note))
      })
      .delete('/:id/dependencies/:dep', async (c) =>
        respond(c, pid(c), (db, find) => {
          find.dependency(c.req.param('dep'))
          db.dependencies = db.dependencies.filter((d) => d.id !== c.req.param('dep'))
        }),
      )

      /* ---------- Besoins ---------- */
      .post('/:id/packages/:pkg/needs', async (c) => {
        const input = await parseBody(c, s.needSchema)
        return respond(c, pid(c), (db, find) => void cmd.createNeed(db, find, pid(c), c.req.param('pkg'), input))
      })
      .patch('/:id/needs/:need', async (c) => {
        const patch = await parseBody(c, s.needPatchSchema)
        return respond(c, pid(c), (_db, find) => cmd.patchNeed(find, c.req.param('need'), patch))
      })
      .delete('/:id/needs/:need', async (c) => respond(c, pid(c), (db, find) => cmd.deleteNeed(db, find, c.req.param('need'))))

      /* ---------- Produits ---------- */
      .post('/:id/needs/:need/products', async (c) => {
        const input = await parseBody(c, s.productSchema)
        return respond(c, pid(c), (db, find) => void cmd.createProduct(db, find, pid(c), c.req.param('need'), input))
      })
      .post('/:id/needs/:need/owned', async (c) => {
        const input = await parseBody(c, s.ownedSchema)
        return respond(c, pid(c), (db, find) => void cmd.declareOwned(db, find, pid(c), c.req.param('need'), input))
      })
      .put('/:id/products/:product', async (c) => {
        const input = await parseBody(c, s.productSchema)
        return respond(c, pid(c), (_db, find) => cmd.patchProduct(find, c.req.param('product'), input))
      })
      .post('/:id/products/:product/status', async (c) => {
        const { status } = await parseBody(c, s.statusSchema)
        return respond(c, pid(c), (db, find) => cmd.setStatus(db, find, c.req.param('product'), status))
      })
      .delete('/:id/products/:product', async (c) => respond(c, pid(c), (db, find) => cmd.deleteProduct(db, find, c.req.param('product'))))

      /* ---------- Offres ---------- */
      .post('/:id/products/:product/offers', async (c) => {
        const input = await parseBody(c, s.offerSchema)
        return respond(c, pid(c), (db, find) => void cmd.createOffer(db, find, pid(c), c.req.param('product'), input))
      })
      .put('/:id/offers/:offer', async (c) => {
        const input = await parseBody(c, s.offerSchema)
        return respond(c, pid(c), (_db, find) => void Object.assign(find.offer(c.req.param('offer')), input))
      })
      .delete('/:id/offers/:offer', async (c) => respond(c, pid(c), (db, find) => cmd.deleteOffer(db, find, c.req.param('offer'))))

      /* ---------- Achats ---------- */
      .put('/:id/products/:product/purchase', async (c) => {
        const input = await parseBody(c, s.purchaseSchema)
        return respond(c, pid(c), (db, find) => cmd.recordPurchase(db, find, pid(c), c.req.param('product'), input))
      })
      .delete('/:id/products/:product/purchase', async (c) => respond(c, pid(c), (db, find) => cmd.cancelPurchase(db, find, c.req.param('product'))))

      /* ---------- Enquêtes : annonces d'occasion ---------- */
      // L'annonce est lue dans le navigateur de l'utilisateur (extension La Bonne Pioche) ; le serveur ne va jamais sur Leboncoin.
      .post('/:id/studies/:study/used-ads', async (c) => {
        const { raw } = await parseBody(c, s.usedAdSchema)
        const id = pid(c)
        const studyId = c.req.param('study')
        const view = buildView(await repo.load(id))
        const study = view.studies.find((x) => x.id === studyId)
        if (!study) throw new BadRequestError('Enquête introuvable')
        const extraction = await analyseUsedAd(raw, `${study.productLabel} (réf. ${study.reference}) — ${study.title}`)
        return respond(c, id, (db, find) => {
          find.study(studyId)
          const existing = db.usedAds.find((a) => a.projectId === id && a.studyId === studyId && a.raw.url === raw.url)
          if (existing) Object.assign(existing, { raw, extraction, readAt: now() })
          else db.usedAds.push({ id: newId(), projectId: id, studyId, raw, extraction, readAt: now() })
        })
      })
      // Relance l'IA sur les annonces déjà lues (texte stocké) : aucune nouvelle lecture de Leboncoin.
      .post('/:id/studies/:study/used-ads/reanalyse', async (c) => {
        const id = pid(c)
        const studyId = c.req.param('study')
        const data = await repo.load(id)
        const study = buildView(data).studies.find((x) => x.id === studyId)
        if (!study) throw new BadRequestError('Enquête introuvable')
        const target = `${study.productLabel} (réf. ${study.reference}) — ${study.title}`
        const results = await Promise.all(
          data.usedAds.filter((a) => a.studyId === studyId).map(async (a) => ({ id: a.id, extraction: await analyseUsedAd(a.raw, target, a.userNotes) })),
        )
        return respond(c, id, (db) => {
          for (const r of results) {
            const ad = db.usedAds.find((a) => a.id === r.id)
            if (ad) ad.extraction = r.extraction
          }
        })
      })
      // Précisions de l'utilisateur sur une annonce (photo, réponse du vendeur) : enregistrées puis réanalyse.
      .patch('/:id/studies/:study/used-ads/:ad', async (c) => {
        const { userNotes } = await parseBody(c, s.usedAdNotesSchema)
        const id = pid(c)
        const data = await repo.load(id)
        const ad = data.usedAds.find((a) => a.id === c.req.param('ad') && a.studyId === c.req.param('study'))
        if (!ad) throw new BadRequestError('Annonce introuvable')
        const study = buildView(data).studies.find((x) => x.id === ad.studyId)!
        const extraction = await analyseUsedAd(ad.raw, `${study.productLabel} (réf. ${study.reference}) — ${study.title}`, userNotes)
        return respond(c, id, (_db, find) => void Object.assign(find.usedAd(ad.id), { userNotes, extraction }))
      })
      .delete('/:id/studies/:study/used-ads/:ad', async (c) =>
        respond(c, pid(c), (db, find) => {
          find.usedAd(c.req.param('ad'))
          db.usedAds = db.usedAds.filter((a) => a.id !== c.req.param('ad'))
        }),
      )
      .put('/:id/studies/:study/decision', async (c) => {
        const { decision } = await parseBody(c, s.decisionSchema)
        return respond(c, pid(c), (_db, find) => {
          const study = find.study(c.req.param('study'))
          if (decision?.usedAdId) find.usedAd(decision.usedAdId)
          study.decision = decision
        })
      })
      .put('/:id/studies/:study/candidate-urls', async (c) => {
        const { urls } = await parseBody(c, s.candidateUrlsSchema)
        return respond(c, pid(c), (_db, find) => void (find.study(c.req.param('study')).candidateUrls = [...new Set(urls)]))
      })

      /* ---------- Assistant : proposition de postes ---------- */
      .post('/:id/proposal', async (c) => {
        const { instruction } = await parseBody(c, s.decomposeSchema)
        const id = pid(c)
        return agentStream(c, async (emit) => {
          const view = buildView(await repo.load(id))
          const proposal = await runDecomposer(view, (text) => void emit({ type: 'status', text }), instruction)
          return buildView(await repo.mutate(id, (db) => void (db.projects.find((p) => p.id === id)!.proposal = proposal)))
        })
      })
      .post('/:id/proposal/apply', async (c) => {
        const { keys } = await parseBody(c, s.applyProposalSchema)
        return respond(c, pid(c), (db, find) => cmd.applyProposal(db, find, pid(c), keys))
      })
      .delete('/:id/proposal', async (c) => respond(c, pid(c), (db) => void (db.projects.find((p) => p.id === pid(c))!.proposal = null)))
  )
}

