import { useState } from 'react'
import { CRITERIA, CRITERIA_LABELS, POWER_LABELS, type Id, type PowerSource, type Product, type ProductInput } from '@atelier/shared'
import { useProjectContext } from '../../components/ProjectLayout'
import { Button, Field, IconButton, Modal, NumberInput, ScoreInput } from '../../components/ui'

const EMPTY: ProductInput = {
  name: '',
  brand: '',
  reference: '',
  category: '',
  description: '',
  targetPriceEur: null,
  specs: [],
  powerSource: 'none',
  platform: null,
  bundledBatteries: 0,
  bundledCharger: false,
  scores: { quality: null, durability: null, performance: null, compatibility: null, availability: null },
  rationale: '',
  imageUrl: null,
  usedPrice: null,
}

const toInput = (p: Product): ProductInput => ({
  name: p.name,
  brand: p.brand,
  reference: p.reference,
  category: p.category,
  description: p.description,
  targetPriceEur: p.targetPriceEur,
  specs: p.specs,
  powerSource: p.powerSource,
  platform: p.platform,
  bundledBatteries: p.bundledBatteries,
  bundledCharger: p.bundledCharger,
  scores: p.scores,
  rationale: p.rationale,
  imageUrl: p.imageUrl,
  usedPrice: p.usedPrice,
})

/** Fiche produit : identification, caractéristiques, batterie, notes d'arbitrage. */
export function ProductDialog({ product, needId, defaults, onClose }: { product: Product | null; needId: Id; defaults?: Partial<ProductInput>; onClose: () => void }) {
  const { project, command } = useProjectContext()
  const [v, setV] = useState<ProductInput>(product ? toInput(product) : { ...EMPTY, ...defaults })
  const set = <K extends keyof ProductInput>(k: K, x: ProductInput[K]) => setV((o) => ({ ...o, [k]: x }))
  const platforms = [...new Set(project.needs.flatMap((n) => n.products.map((x) => x.platform)).filter((x): x is string => !!x))]

  const save = async () => {
    const clean = { ...v, specs: v.specs.filter((s) => s.label.trim()), platform: v.powerSource === 'cordless' ? v.platform?.trim() || null : null }
    const ok = await command.run((api) => (product ? api.updateProduct(product.id, clean) : api.createProduct(needId, clean)), product ? 'Produit modifié' : 'Produit ajouté')
    if (ok) onClose()
  }

  return (
    <Modal
      wide
      title={product ? `Modifier ${product.name}` : 'Nouveau produit'}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button variant="primary" disabled={!v.name.trim() || command.pending} onClick={save}>
            Enregistrer
          </Button>
        </>
      }
    >
      <div className="form-grid cols-3">
        <Field label="Nom / modèle">
          <input autoFocus value={v.name} onChange={(e) => set('name', e.target.value)} placeholder="GSR 18V-65" />
        </Field>
        <Field label="Marque">
          <input value={v.brand} onChange={(e) => set('brand', e.target.value)} placeholder="Bosch Professional" />
        </Field>
        <Field label="Référence exacte">
          <input value={v.reference} onChange={(e) => set('reference', e.target.value)} placeholder="06019N3203" />
        </Field>
        <Field label="Catégorie" hint="Sert à repérer les doublons">
          <input value={v.category} onChange={(e) => set('category', e.target.value)} placeholder="Perceuse-visseuse" />
        </Field>
        <Field label="Prix cible (unitaire)">
          <NumberInput value={v.targetPriceEur} nullable onChange={(n) => set('targetPriceEur', n)} suffix="€" />
        </Field>
        <Field label="Alimentation">
          <select value={v.powerSource} onChange={(e) => set('powerSource', e.target.value as PowerSource)}>
            {(Object.keys(POWER_LABELS) as PowerSource[]).map((k) => (
              <option key={k} value={k}>
                {POWER_LABELS[k]}
              </option>
            ))}
          </select>
        </Field>
        {v.powerSource === 'cordless' && (
          <>
            <Field label="Plateforme de batteries">
              <input list="platforms" value={v.platform ?? ''} onChange={(e) => set('platform', e.target.value)} placeholder="Bosch Professional 18V" />
              <datalist id="platforms">
                {platforms.map((x) => (
                  <option key={x} value={x} />
                ))}
              </datalist>
            </Field>
            <Field label="Batteries fournies" hint="0 = version nue / solo">
              <NumberInput value={v.bundledBatteries} onChange={(n) => set('bundledBatteries', Math.round(n ?? 0))} />
            </Field>
            <label className="check align-end">
              <input type="checkbox" checked={v.bundledCharger} onChange={(e) => set('bundledCharger', e.target.checked)} />
              <span>Chargeur fourni</span>
            </label>
          </>
        )}
        <Field label="Description" span={2}>
          <textarea rows={2} value={v.description} onChange={(e) => set('description', e.target.value)} />
        </Field>
        <Field label="Photo" hint="URL ou /products/…">
          <input value={v.imageUrl ?? ''} onChange={(e) => set('imageUrl', e.target.value.trim() || null)} placeholder="https://…" />
        </Field>
      </div>

      <h4 className="subhead">Repère occasion</h4>
      <div className="form-grid cols-3">
        <Field label="Bonne affaire à viser">
          <NumberInput
            value={v.usedPrice?.targetEur ?? null}
            nullable
            suffix="€"
            onChange={(n) =>
              set('usedPrice', n == null ? null : { lowEur: n, highEur: n, estimate: true, source: '', checkedAt: null, ...v.usedPrice, targetEur: n })
            }
          />
        </Field>
        {v.usedPrice && (
          <>
            <Field label="Annonces : de">
              <NumberInput value={v.usedPrice.lowEur} suffix="€" onChange={(n) => set('usedPrice', { ...v.usedPrice!, lowEur: n ?? 0 })} />
            </Field>
            <Field label="à">
              <NumberInput value={v.usedPrice.highEur} suffix="€" onChange={(n) => set('usedPrice', { ...v.usedPrice!, highEur: n ?? 0 })} />
            </Field>
            <Field label="Source" span={2}>
              <input value={v.usedPrice.source} onChange={(e) => set('usedPrice', { ...v.usedPrice!, source: e.target.value })} placeholder="Leboncoin, 6 annonces relevées" />
            </Field>
            <label className="check align-end">
              <input type="checkbox" checked={v.usedPrice.estimate} onChange={(e) => set('usedPrice', { ...v.usedPrice!, estimate: e.target.checked })} />
              <span>Estimation</span>
            </label>
          </>
        )}
      </div>

      <h4 className="subhead">Caractéristiques techniques</h4>
      <div className="specs-edit">
        {v.specs.map((s, i) => (
          <div key={i} className="row">
            <input value={s.label} placeholder="Caractéristique" onChange={(e) => set('specs', v.specs.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
            <input className="grow" value={s.value} placeholder="Valeur" onChange={(e) => set('specs', v.specs.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} />
            <IconButton icon="close" label="Retirer" onClick={() => set('specs', v.specs.filter((_, j) => j !== i))} />
          </div>
        ))}
        <Button size="sm" icon="plus" variant="ghost" onClick={() => set('specs', [...v.specs, { label: '', value: '' }])}>
          Ajouter une caractéristique
        </Button>
      </div>

      <h4 className="subhead">Évaluation (1 à 5)</h4>
      <div className="scores-edit">
        {CRITERIA.map((c) => (
          <div key={c} className="row">
            <span className="score-label">{CRITERIA_LABELS[c]}</span>
            <ScoreInput value={v.scores[c]} onChange={(x) => set('scores', { ...v.scores, [c]: x })} />
          </div>
        ))}
      </div>
      <Field label="Justification / notes de décision">
        <textarea rows={2} value={v.rationale} onChange={(e) => set('rationale', e.target.value)} placeholder="Pourquoi ce produit, ou pourquoi pas." />
      </Field>
    </Modal>
  )
}
