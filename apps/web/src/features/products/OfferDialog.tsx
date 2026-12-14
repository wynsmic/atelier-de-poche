import { useState } from 'react'
import { AVAILABILITY_LABELS, type Id, type MerchantOffer, type MerchantOfferInput } from '@atelier/shared'
import { useProjectContext } from '../../components/ProjectLayout'
import { Button, Field, Modal, NumberInput } from '../../components/ui'
import { euro, today } from '../../lib/format'

/** Offre d'un vendeur : on saisit le prix ET tout ce qui fait le coût livré réel. */
export function OfferDialog({ offer, productId, quantity, onClose }: { offer: MerchantOffer | null; productId: Id; quantity: number; onClose: () => void }) {
  const { project, command } = useProjectContext()
  const country = project.requirement.country
  const [v, setV] = useState<MerchantOfferInput>(
    offer
      ? {
          merchant: offer.merchant,
          url: offer.url,
          priceEur: offer.priceEur,
          shippingEur: offer.shippingEur,
          feesEur: offer.feesEur,
          country: offer.country,
          shipsToUser: offer.shipsToUser,
          availability: offer.availability,
          returnPolicy: offer.returnPolicy,
          warrantyMonths: offer.warrantyMonths,
          checkedAt: offer.checkedAt,
          note: offer.note,
        }
      : { merchant: '', url: '', priceEur: 0, shippingEur: 0, feesEur: 0, country, shipsToUser: true, availability: 'in_stock', returnPolicy: '', warrantyMonths: 24, checkedAt: today(), note: '' },
  )
  const set = <K extends keyof MerchantOfferInput>(k: K, x: MerchantOfferInput[K]) => setV((o) => ({ ...o, [k]: x }))
  const foreign = v.country.toUpperCase() !== country.toUpperCase()

  const save = async () => {
    const input = { ...v, shipsToUser: foreign ? v.shipsToUser : true, url: v.url.trim() }
    const ok = await command.run((api) => (offer ? api.updateOffer(offer.id, input) : api.createOffer(productId, input)), offer ? 'Offre modifiée' : 'Offre ajoutée')
    if (ok) onClose()
  }

  return (
    <Modal
      title={offer ? `Offre ${offer.merchant}` : 'Nouvelle offre'}
      onClose={onClose}
      footer={
        <>
          <span className="muted small">
            Aperçu : {euro(v.priceEur)} × {quantity} + frais = <b>{euro(Math.round((v.priceEur * quantity + v.shippingEur + v.feesEur) * 100) / 100)}</b> livré
          </span>
          <span className="spacer" />
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button variant="primary" disabled={!v.merchant.trim() || command.pending} onClick={save}>
            Enregistrer
          </Button>
        </>
      }
    >
      <div className="form-grid cols-3">
        <Field label="Vendeur">
          <input autoFocus value={v.merchant} onChange={(e) => set('merchant', e.target.value)} placeholder="ManoMano, Amazon.fr…" />
        </Field>
        <Field label="URL du produit" span={2}>
          <input type="url" value={v.url} onChange={(e) => set('url', e.target.value)} placeholder="https://" />
        </Field>
        <Field label="Prix TTC unitaire">
          <NumberInput value={v.priceEur} onChange={(n) => set('priceEur', n ?? 0)} suffix="€" />
        </Field>
        <Field label="Livraison">
          <NumberInput value={v.shippingEur} onChange={(n) => set('shippingEur', n ?? 0)} suffix="€" />
        </Field>
        <Field label="Frais annexes" hint="Douane, frais de service…">
          <NumberInput value={v.feesEur} onChange={(n) => set('feesEur', n ?? 0)} suffix="€" />
        </Field>
        <Field label="Pays d’expédition">
          <input value={v.country} maxLength={2} onChange={(e) => set('country', e.target.value.toUpperCase())} />
        </Field>
        {foreign && (
          <Field label={`Livraison vers ${country}`} hint="Non vérifiée = offre non comptée">
            <select value={v.shipsToUser === null ? 'null' : String(v.shipsToUser)} onChange={(e) => set('shipsToUser', e.target.value === 'null' ? null : e.target.value === 'true')}>
              <option value="null">Non vérifiée</option>
              <option value="true">Vérifiée : livre en {country}</option>
              <option value="false">Ne livre pas</option>
            </select>
          </Field>
        )}
        <Field label="Disponibilité">
          <select value={v.availability} onChange={(e) => set('availability', e.target.value as MerchantOfferInput['availability'])}>
            {(Object.keys(AVAILABILITY_LABELS) as MerchantOfferInput['availability'][]).map((k) => (
              <option key={k} value={k}>
                {AVAILABILITY_LABELS[k]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Conditions de retour">
          <input value={v.returnPolicy} onChange={(e) => set('returnPolicy', e.target.value)} placeholder="30 jours" />
        </Field>
        <Field label="Garantie">
          <NumberInput value={v.warrantyMonths} nullable onChange={(n) => set('warrantyMonths', n == null ? null : Math.round(n))} suffix="mois" />
        </Field>
        <Field label="Note" span={2}>
          <input value={v.note} onChange={(e) => set('note', e.target.value)} placeholder="Frais de port à vérifier, prix vu sur un comparateur…" />
        </Field>
        <Field label="Relevé le">
          <input type="date" value={v.checkedAt ?? ''} onChange={(e) => set('checkedAt', e.target.value || null)} />
        </Field>
      </div>
    </Modal>
  )
}
