import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  BillingCycle,
  PaymentProvider,
  SubscriptionPlanTier,
} from '@mobiguard/shared-types';
import { StatusBadge } from '../components/StatusBadge';
import {
  mobiguardApi,
  PaymentRecord,
  PlanRecord,
  SubscriptionSummary,
} from '../services/mobiguard.api';

export function SubscriptionsPage() {
  const [plans, setPlans] = useState<PlanRecord[]>([]);
  const [summary, setSummary] = useState<SubscriptionSummary | null>(null);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [selectedTier, setSelectedTier] = useState<SubscriptionPlanTier>(
    SubscriptionPlanTier.PREMIUM,
  );
  const [billingCycle, setBillingCycle] = useState<BillingCycle>(
    BillingCycle.MONTHLY,
  );
  const [provider, setProvider] = useState<PaymentProvider>(
    PaymentProvider.MPESA,
  );
  const [payerPhone, setPayerPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadBilling = useCallback(async () => {
    try {
      const [plansRes, subRes, histRes] = await Promise.all([
        mobiguardApi.listPlans(),
        mobiguardApi.getMySubscription(),
        mobiguardApi.getPaymentHistory(1, 25),
      ]);
      setPlans(plansRes);
      setSummary(subRes);
      setPayments(histRes.items);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao carregar subscrições.',
      );
    }
  }, []);

  useEffect(() => {
    void loadBilling();
  }, [loadBilling]);

  const handleActivateFree = async () => {
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      await mobiguardApi.activateFreeSubscription();
      setInfo('Plano Free activado.');
      await loadBilling();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao activar plano.');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckout = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      const res = await mobiguardApi.createCheckout({
        planTier: selectedTier,
        billingCycle,
        provider,
        ...(payerPhone.trim() ? { payerPhone: payerPhone.trim() } : {}),
      });
      setInfo(
        `Pedido de pagamento ${res.payment.providerReference} criado (${res.payment.amountMzn} MT). A subscrição será activada após confirmação por webhook do fornecedor.`,
      );
      await loadBilling();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao iniciar checkout.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="mg-page-header">
        <div>
          <h1 className="mg-page-title">Subscrições & Pagamentos</h1>
          <p className="mg-page-subtitle">
            Planos comerciais, limites de dispositivos e histórico de transacções
          </p>
        </div>
      </div>

      {error && <div className="mg-alert mg-alert-error">{error}</div>}
      {info && <div className="mg-alert mg-alert-info">{info}</div>}

      <div className="mg-panel">
        <h2 className="mg-panel-title">Subscrição Actual</h2>
        {summary?.subscription ? (
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
            <div>
              <strong>Plano:</strong> {summary.subscription.plan.name}
            </div>
            <div>
              <StatusBadge status={summary.subscription.status} />
            </div>
            <div>
              <strong>Dispositivos:</strong> {summary.activeDeviceCount} /{' '}
              {summary.maxDevices}
            </div>
            {summary.subscription.endsAt && (
              <div>
                <strong>Válido até:</strong>{' '}
                {new Date(summary.subscription.endsAt).toLocaleDateString()}
              </div>
            )}
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <span>Sem subscrição registada (quota padrão: 1 dispositivo).</span>
            <button
              type="button"
              className="mg-btn mg-btn-secondary"
              disabled={busy}
              onClick={() => void handleActivateFree()}
            >
              Activar Plano Free
            </button>
          </div>
        )}
      </div>

      <div className="mg-panel">
        <h2 className="mg-panel-title">Planos Disponíveis</h2>
        <div className="mg-table-wrap">
          <table className="mg-table">
            <thead>
              <tr>
                <th>Plano</th>
                <th>Mensal (MT)</th>
                <th>Anual (MT)</th>
                <th>Dispositivos</th>
                <th>Histórico</th>
                <th>Descrição</th>
              </tr>
            </thead>
            <tbody>
              {plans.map((plan) => (
                <tr key={plan.id}>
                  <td>
                    <strong>{plan.name}</strong>
                  </td>
                  <td>{plan.monthlyPriceMzn} MT</td>
                  <td>{plan.annualPriceMzn} MT</td>
                  <td>{plan.maxDevices}</td>
                  <td>{plan.historyDays} dias</td>
                  <td>{plan.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mg-panel">
        <h2 className="mg-panel-title">Iniciar Pagamento (Checkout)</h2>
        <form onSubmit={(e) => void handleCheckout(e)}>
          <div className="mg-form-grid">
            <div className="mg-field">
              <label className="mg-label">Plano pago</label>
              <select
                className="mg-select"
                value={selectedTier}
                onChange={(e) =>
                  setSelectedTier(e.target.value as SubscriptionPlanTier)
                }
              >
                {plans
                  .filter(
                    (p) =>
                      p.isPublicCheckout && p.tier !== SubscriptionPlanTier.FREE,
                  )
                  .map((p) => (
                    <option key={p.id} value={p.tier}>
                      {p.name} ({p.monthlyPriceMzn} MT/mês)
                    </option>
                  ))}
              </select>
            </div>
            <div className="mg-field">
              <label className="mg-label">Periodicidade</label>
              <select
                className="mg-select"
                value={billingCycle}
                onChange={(e) => setBillingCycle(e.target.value as BillingCycle)}
              >
                <option value={BillingCycle.MONTHLY}>Mensal</option>
                <option value={BillingCycle.ANNUAL}>Anual</option>
              </select>
            </div>
            <div className="mg-field">
              <label className="mg-label">Método de pagamento</label>
              <select
                className="mg-select"
                value={provider}
                onChange={(e) => setProvider(e.target.value as PaymentProvider)}
              >
                <option value={PaymentProvider.MPESA}>M-Pesa</option>
                <option value={PaymentProvider.EMOLA}>e-Mola</option>
                <option value={PaymentProvider.MKESH}>mKesh</option>
                <option value={PaymentProvider.BANK_CARD}>Cartão Bancário</option>
                <option value={PaymentProvider.BANK_TRANSFER}>
                  Transferência Bancária
                </option>
              </select>
            </div>
            <div className="mg-field">
              <label className="mg-label">Telefone da carteira (opcional)</label>
              <input
                className="mg-input"
                value={payerPhone}
                onChange={(e) => setPayerPhone(e.target.value)}
                placeholder="+258841234567"
              />
            </div>
          </div>
          <button type="submit" className="mg-btn mg-btn-primary" disabled={busy}>
            {busy ? 'A iniciar...' : 'Iniciar pagamento'}
          </button>
        </form>
      </div>

      <div className="mg-panel">
        <h2 className="mg-panel-title">Histórico de Pagamentos ({payments.length})</h2>
        <div className="mg-table-wrap">
          <table className="mg-table">
            <thead>
              <tr>
                <th>Referência</th>
                <th>Fornecedor</th>
                <th>Montante</th>
                <th>Estado</th>
                <th>Data</th>
              </tr>
            </thead>
            <tbody>
              {payments.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ color: '#475569' }}>
                    Nenhuma transacção registada.
                  </td>
                </tr>
              ) : (
                payments.map((pay) => (
                  <tr key={pay.id}>
                    <td>
                      <code>{pay.providerReference}</code>
                    </td>
                    <td>{pay.provider}</td>
                    <td>
                      {pay.amountMzn} {pay.currency}
                    </td>
                    <td>
                      <StatusBadge status={pay.status} />
                    </td>
                    <td>{new Date(pay.createdAt).toLocaleString()}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
