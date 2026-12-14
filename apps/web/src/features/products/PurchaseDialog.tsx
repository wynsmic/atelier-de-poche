import { useState } from 'react'
import type { Product } from '@atelier/shared'
import { useProjectContext } from '../../components/ProjectLayout'
import { Button, Field, Modal, NumberInput } from '../../components/ui'
import { today } from '../../lib/format'

/** Enregistre un achat réel : le montant payé remplace l'estimation dans le budget. */
export function PurchaseDialog({ product, onClose }: { product: Product; onClose: () => void }) {
  const { command } = useProjectContext()
  const best = product.offers.find((o) => o.id === product.bestOfferId) ?? null
  const [offerId, setOfferId] = useState<string>(product.purchase?.offerId ?? best?.id ?? '')
  const offer = product.offers.find((o) => o.id === offerId) ?? null
  const [merchant, setMerchant] = useState(product.purchase?.merchant ?? best?.merchant ?? '')
  const [paid, setPaid] = useState<number | null>(product.purchase?.paidEur ?? best?.landedEur ?? product.costEur)
  const [date, setDate] = useState(product.purchase?.date ?? today())

  const pickOffer = (id: string) => {
    setOfferId(id)
    const o = product.offers.find((x) => x.id === id)
    if (o) {
      setMerchant(o.merchant)
      setPaid(o.landedEur)
    }
  }
  const save = async () => {
    const ok = await command.run((api) => api.purchase(product.id, { offerId: offer?.id ?? null, merchant: merchant.trim(), paidEur: paid ?? 0, date }), `${product.name} acheté`)
    if (ok) onClose()
  }

  return (
    <Modal
      title={`Achat : ${product.name}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button variant="primary" icon="check" disabled={!merchant.trim() || paid == null || command.pending} onClick={save}>
            Enregistrer l’achat
          </Button>
        </>
      }
    >
      <div className="form-grid">
        {product.offers.length > 0 && (
          <Field label="Offre utilisée" span={2}>
            <select value={offerId} onChange={(e) => pickOffer(e.target.value)}>
              <option value="">Autre (hors offres saisies)</option>
              {product.offers.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.merchant} — {o.landedEur.toLocaleString('fr-FR')} € livré{o.accessible ? '' : ' (non vérifiée)'}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Vendeur">
          <input value={merchant} onChange={(e) => setMerchant(e.target.value)} />
        </Field>
        <Field label="Montant payé" hint="Total livré, frais compris">
          <NumberInput value={paid} nullable onChange={setPaid} suffix="€" />
        </Field>
        <Field label="Date">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>
    </Modal>
  )
}
