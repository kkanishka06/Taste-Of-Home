import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Cpu,
  Database,
  DollarSign,
  FileText,
  GitBranch,
  Layers,
  Package,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import type {
  AuthUser,
  CravingView,
  DemandPredictionResponse,
  DishItem,
  FestivalBoxView,
  GroupOrderView,
} from '../types/app';

interface AdminDashboardViewProps {
  currentUser: AuthUser | null;
  onRequireAdminSignIn: () => void;
}

type AdminSectionId =
  | 'overview'
  | 'customers'
  | 'chef_apps'
  | 'chef_verify'
  | 'menu_mod'
  | 'orders'
  | 'subscriptions'
  | 'cravings'
  | 'groups'
  | 'payments'
  | 'payouts'
  | 'refunds'
  | 'finance'
  | 'analytics'
  | 'ml_center'
  | 'ml_monitoring'
  | 'ml_registry'
  | 'ml_training'
  | 'audit_logs';

interface AdminCustomerRow {
  user_id: string;
  email: string;
  full_name: string;
  phone: string;
  locality: string;
  created_at: string;
}

interface AdminChefRow {
  chef_id: string;
  user_id: string;
  full_name: string;
  phone: string;
  locality: string;
  hometown: string;
  state: string;
  cuisine_specialties: string[];
  signature_dishes: string[];
  kitchen_capacity: number;
  remaining_capacity: number;
  fssai_number: string;
  verification_status: 'pending' | 'verified' | 'rejected';
  verification_notes: string;
  is_active: boolean;
  is_demo_seed: boolean;
  created_at: string;
}

interface AdminOrderRow {
  order_id: string;
  customer_id: string;
  customer_name: string;
  chef_id: string;
  chef_name: string;
  dish_id: string;
  dish_name: string;
  cuisine: string;
  meal_slot: string;
  order_date: string;
  quantity: number;
  unit_price_inr: number;
  gross_amount_inr: number;
  commission_rate: number;
  commission_inr: number;
  chef_payout_inr: number;
  delivery_fee_inr: number;
  packaging_fee_inr: number;
  payment_gateway_fee_inr: number;
  discount_inr: number;
  refund_inr: number;
  payment_status: 'paid' | 'failed' | 'refunded';
  order_status: string;
  delivery_locality: string;
  is_demo_seed: number;
  created_at: string;
}

interface AdminSubscriptionRow {
  sub_id: string;
  customer_name: string;
  chef_name: string;
  plan_type: string;
  meal_slots_json: string;
  dietary_preference: string;
  total_meals: number;
  remaining_meals: number;
  price_paid_inr: number;
  start_date: string;
  end_date: string;
  status: string;
  delivery_locality: string;
  is_demo_seed: number;
}

interface AdminPayoutRow {
  payout_id: string;
  chef_id: string;
  chef_name: string;
  amount_inr: number;
  orders_covered_count: number;
  status: string;
  settled_at: string | null;
  created_at: string;
}

interface FinanceConfigRow {
  category: string;
  commission_rate: number;
  packaging_fee_inr: number;
  delivery_cost_inr: number;
  updated_at: string;
}

interface AdminFinanceSummary {
  grossOrderValueInr: number;
  completedAndPaidOrders: number;
  demoSeedOrdersCount: number;
  livePaidOrdersCount: number;
  platformCommissionRevenueInr: number;
  chefPayoutsInr: number;
  deliveryExpensesInr: number;
  packagingExpensesInr: number;
  paymentGatewayFeesInr: number;
  discountsInr: number;
  refundsInr: number;
  contributionMarginInr: number;
  operatingExpensesInr: number;
  operatingProfitInr: number;
  commissionConfig: FinanceConfigRow[];
  transparencyNote: string;
}

interface AuditEventRow {
  event_id: string;
  event_type: string;
  actor: string;
  target_id: string;
  details_json: string;
  created_at: string;
}

interface AdminOverviewPayload {
  customers: AdminCustomerRow[];
  chefs: AdminChefRow[];
  dishes: DishItem[];
  orders: AdminOrderRow[];
  subscriptions: AdminSubscriptionRow[];
  cravings: CravingView[];
  groups: GroupOrderView[];
  festivalBoxes: FestivalBoxView[];
  payouts: AdminPayoutRow[];
  finance: AdminFinanceSummary;
  auditEvents: AuditEventRow[];
}

interface ProductionModelInfo {
  version_id: string;
  model_name: string;
  version_number: number;
  algorithm: string;
  status: string;
  dataset_fingerprint: string;
  test_mae: number;
  test_rmse: number;
  test_r2: number;
  feature_importances: Array<{ feature: string; importance: number }>;
  trained_at: string;
}

interface DriftFeatureReport {
  feature: string;
  kind: string;
  psi: number;
  ksStatistic?: number;
  ksPValue?: number;
  drifted: boolean;
  status: string;
  detail: string;
}

interface DriftReport {
  report_id: string;
  reference_source: string;
  current_source: string;
  reference_count: number;
  current_count: number;
  overall_status: 'no_drift' | 'moderate_drift' | 'drift_detected';
  max_psi: number;
  drifted_features_count: number;
  retraining_recommended: boolean;
  feature_reports: DriftFeatureReport[];
  summary_note: string;
  created_at: string;
}

interface MonitoringSummaryPayload {
  totalPredictions: number;
  successCount: number;
  errorCount: number;
  errorRatePct: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  predictionStats: {
    mean: number | null;
    min: number | null;
    max: number | null;
  };
  groundTruthMonitoring: {
    labeledCount: number;
    unlabeledCount: number;
    status: 'labels_unavailable' | 'evaluated_on_labeled_logs';
    mae: number | null;
    rmse: number | null;
    r2: number | null;
    note: string;
  };
  latestDriftReport: DriftReport | null;
}

interface PredictionLogRow {
  log_id: string;
  model_version_id: string | null;
  model_algorithm: string | null;
  order_date: string | null;
  dish_id: string | null;
  cuisine: string | null;
  meal_slot: string | null;
  price: number | null;
  chef_capacity: number | null;
  rolling_7d_avg_demand: number | null;
  is_festival: number | null;
  predicted_quantity: number | null;
  actual_demand: number | null;
  latency_ms: number;
  status: 'success' | 'error';
  error_message: string | null;
  created_at: string;
}

interface ModelVersionRow {
  version_id: string;
  model_name: string;
  version_number: number;
  run_id: string;
  algorithm: string;
  dataset_fingerprint: string;
  status: 'Candidate' | 'Validated' | 'Production' | 'Rejected' | 'Archived';
  test_mae: number;
  test_rmse: number;
  test_r2: number;
  baseline_rmse: number;
  decision_reason: string;
  promoted_by: string | null;
  created_at: string;
  updated_at: string;
}

interface ExperimentRunRow {
  run_id: string;
  experiment_name?: string;
  algorithm: string;
  trigger_source: string;
  dataset_fingerprint: string;
  train_count: number;
  test_count: number;
  train_rmse: number;
  test_mae: number;
  test_rmse: number;
  test_r2: number;
  training_duration_ms: number;
  created_at: string;
}

interface RetrainTriggerSummary {
  shouldRetrain: boolean;
  reasons: string[];
  latestDriftStatus: string | null;
  latestMaxPsi: number | null;
  psiThreshold: number;
  labeledProductionLogs: number;
  minLabeledRowsForTrigger: number;
}

interface RetrainingJobRow {
  job_id: string;
  trigger_type: string;
  status: string;
  new_records_count: number;
  dataset_fingerprint: string;
  candidate_version_id: string | null;
  previous_production_version_id: string | null;
  champion_holdout_rmse: number | null;
  challenger_holdout_rmse: number | null;
  decision: string;
  decision_reason: string;
  actor: string;
  created_at: string;
}

const SIDEBAR_GROUPS: Array<{
  group: string;
  items: Array<{ id: AdminSectionId; label: string }>;
}> = [
  {
    group: 'Operations',
    items: [
      { id: 'overview', label: 'Platform Overview' },
      { id: 'customers', label: 'Customer Management' },
      { id: 'chef_apps', label: 'Chef Applications' },
      { id: 'chef_verify', label: 'Chef Verification' },
      { id: 'menu_mod', label: 'Menu Moderation' },
      { id: 'audit_logs', label: 'System & Audit Logs' },
    ],
  },
  {
    group: 'Orders & Programs',
    items: [
      { id: 'orders', label: 'Order Management' },
      { id: 'subscriptions', label: 'Subscriptions' },
      { id: 'cravings', label: 'Custom Food Requests' },
      { id: 'groups', label: 'Group Orders' },
    ],
  },
  {
    group: 'Payments & Finance',
    items: [
      { id: 'payments', label: 'Payment Tracking' },
      { id: 'payouts', label: 'Chef Payouts' },
      { id: 'refunds', label: 'Refund Management' },
      { id: 'finance', label: 'Financial Management' },
    ],
  },
  {
    group: 'Analytics & MLOps',
    items: [
      { id: 'analytics', label: 'Marketplace Analytics' },
      { id: 'ml_center', label: 'ML Intelligence Center' },
      { id: 'ml_monitoring', label: 'Model Monitoring & Drift' },
      { id: 'ml_registry', label: 'Model Registry' },
      { id: 'ml_training', label: 'Training & Auto-Retrain' },
    ],
  },
];

function formatInr(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function AdminDashboardView({
  currentUser,
  onRequireAdminSignIn,
}: AdminDashboardViewProps) {
  const [section, setSection] = useState<AdminSectionId>('overview');
  const [loading, setLoading] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [overview, setOverview] = useState<AdminOverviewPayload | null>(null);
  const [prodModel, setProdModel] = useState<ProductionModelInfo | null>(null);
  const [monitoring, setMonitoring] = useState<MonitoringSummaryPayload | null>(
    null,
  );
  const [predictionLogs, setPredictionLogs] = useState<PredictionLogRow[]>([]);
  const [driftReports, setDriftReports] = useState<DriftReport[]>([]);
  const [models, setModels] = useState<ModelVersionRow[]>([]);
  const [runs, setRuns] = useState<ExperimentRunRow[]>([]);
  const [triggers, setTriggers] = useState<RetrainTriggerSummary | null>(null);
  const [jobs, setJobs] = useState<RetrainingJobRow[]>([]);

  // Interactive admin form states
  const [chefVerifyNote, setChefVerifyNote] = useState<Record<string, string>>(
    {},
  );
  const [commissionEdits, setCommissionEdits] = useState<
    Record<string, number>
  >({});
  const [actualInputs, setActualInputs] = useState<Record<string, string>>({});

  // ML Intelligence Sandbox state
  const [predDishId, setPredDishId] = useState('MH_PURANPOLI');
  const [predSlot, setPredSlot] = useState<'breakfast' | 'lunch' | 'dinner'>(
    'lunch',
  );
  const [predDate, setPredDate] = useState('2026-12-15');
  const [predIsFestival, setPredIsFestival] = useState<0 | 1>(0);
  const [predRolling7d, setPredRolling7d] = useState(22);
  const [predConfirmed, setPredConfirmed] = useState(14);
  const [predCapacity, setPredCapacity] = useState(40);
  const [predResult, setPredResult] =
    useState<DemandPredictionResponse | null>(null);

  // Retraining options
  const [retrainAlgo, setRetrainAlgo] = useState<
    'gradient_boosting' | 'random_forest'
  >('gradient_boosting');
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const isAdmin = currentUser?.role === 'admin';

  async function loadAllAdminData() {
    if (!isAdmin) return;
    setLoading(true);
    setErrorBanner(null);
    try {
      const [
        ovRes,
        prodRes,
        monRes,
        logsRes,
        driftRes,
        modelsRes,
        expRes,
        trigRes,
        jobsRes,
      ] = await Promise.all([
        apiFetch<AdminOverviewPayload>('/api/admin/overview'),
        apiFetch<ProductionModelInfo>('/api/ml/production-model'),
        apiFetch<MonitoringSummaryPayload>('/api/ml/monitoring'),
        apiFetch<{ logs: PredictionLogRow[] }>(
          '/api/ml/prediction-logs?limit=40',
        ),
        apiFetch<{ reports: DriftReport[] }>('/api/ml/drift/reports'),
        apiFetch<{ models: ModelVersionRow[] }>('/api/ml/models'),
        apiFetch<{ runs: ExperimentRunRow[] }>('/api/ml/experiments'),
        apiFetch<RetrainTriggerSummary>('/api/ml/retraining/triggers'),
        apiFetch<{ jobs: RetrainingJobRow[] }>('/api/ml/retraining/jobs'),
      ]);

      setOverview(ovRes);
      setProdModel(prodRes);
      setMonitoring(monRes);
      setPredictionLogs(logsRes.logs);
      setDriftReports(driftRes.reports);
      setModels(modelsRes.models);
      setRuns(expRes.runs);
      setTriggers(trigRes);
      setJobs(jobsRes.jobs);

      const initialRates: Record<string, number> = {};
      for (const cfg of ovRes.finance.commissionConfig) {
        initialRates[cfg.category] = Math.round(cfg.commission_rate * 100);
      }
      setCommissionEdits(initialRates);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Failed to load admin telemetry.',
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAllAdminData();
  }, [currentUser?.role, currentUser?.user_id]);

  async function handleVerifyChef(
    chefId: string,
    status: 'verified' | 'rejected',
  ) {
    setBusyAction(`verify-${chefId}`);
    setErrorBanner(null);
    setStatusBanner(null);
    try {
      await apiFetch(`/api/admin/chefs/${chefId}/verify`, {
        method: 'POST',
        body: JSON.stringify({
          status,
          notes:
            chefVerifyNote[chefId] ||
            (status === 'verified'
              ? 'Kitchen inspection & FSSAI verification completed.'
              : 'Rejected pending kitchen documentation.'),
        }),
      });
      setStatusBanner(`Chef ${chefId} marked as ${status}.`);
      await loadAllAdminData();
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Chef verification update failed.',
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleToggleDish(dishId: string, currentAvailable: boolean) {
    setBusyAction(`dish-${dishId}`);
    setErrorBanner(null);
    setStatusBanner(null);
    try {
      await apiFetch(`/api/admin/dishes/${dishId}/availability`, {
        method: 'PATCH',
        body: JSON.stringify({ isAvailable: !currentAvailable }),
      });
      setStatusBanner(
        `Dish ${dishId} is now ${!currentAvailable ? 'active' : 'paused'} on the marketplace.`,
      );
      await loadAllAdminData();
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Failed to update dish status.',
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRefundOrder(orderId: string) {
    setBusyAction(`refund-${orderId}`);
    setErrorBanner(null);
    setStatusBanner(null);
    try {
      await apiFetch(`/api/admin/orders/${orderId}/refund`, {
        method: 'POST',
      });
      setStatusBanner(`Refund issued and ledger updated for order ${orderId}.`);
      await loadAllAdminData();
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Refund processing failed.',
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSettlePayout(chefId: string) {
    setBusyAction(`payout-${chefId}`);
    setErrorBanner(null);
    setStatusBanner(null);
    try {
      const res = await apiFetch<{
        payout: { payout_id: string; amount_inr: number };
      }>('/api/admin/payouts/settle', {
        method: 'POST',
        body: JSON.stringify({ chefId }),
      });
      setStatusBanner(
        `Settled ${formatInr(res.payout.amount_inr)} to chef ${chefId} (Ref: ${res.payout.payout_id}).`,
      );
      await loadAllAdminData();
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Payout settlement failed.',
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleUpdateCommission(category: string) {
    const pct = commissionEdits[category];
    if (typeof pct !== 'number' || pct < 5 || pct > 40) {
      setErrorBanner('Commission percentage must be between 5% and 40%.');
      return;
    }
    setBusyAction(`comm-${category}`);
    setErrorBanner(null);
    setStatusBanner(null);
    try {
      await apiFetch('/api/admin/finance/config', {
        method: 'PUT',
        body: JSON.stringify({
          category,
          commissionRate: Number((pct / 100).toFixed(4)),
        }),
      });
      setStatusBanner(
        `Commission rate for ${category} updated to ${pct}%. Applies to all new transactions.`,
      );
      await loadAllAdminData();
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Commission update failed.',
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRunPredictionSandbox() {
    setBusyAction('sandbox-predict');
    setErrorBanner(null);
    setStatusBanner(null);
    try {
      const catalogMatch = overview?.dishes.find(
        (d) => d.dish_id === predDishId,
      );
      const res = await apiFetch<DemandPredictionResponse>('/api/ml/predict', {
        method: 'POST',
        body: JSON.stringify({
          dish_id: predDishId,
          dish_name: catalogMatch?.dish_name,
          cuisine: catalogMatch?.cuisine,
          dish_category: catalogMatch?.dish_category,
          price: catalogMatch?.price_inr,
          meal_slot: predSlot,
          order_date: predDate,
          is_festival: predIsFestival,
          rolling_7d_avg_demand: predRolling7d,
          confirmed_orders: predConfirmed,
          chef_capacity: predCapacity,
        }),
      });
      setPredResult(res);
      setStatusBanner(
        `Live inference completed via model v${res.served_by_version_number} in ${res.latency_ms} ms and logged to monitoring.`,
      );
      await loadAllAdminData();
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Prediction call failed.',
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRecordActual(logId: string) {
    const raw = actualInputs[logId];
    const val = Number(raw);
    if (raw === undefined || raw.trim() === '' || Number.isNaN(val) || val < 0) {
      setErrorBanner('Enter a valid non-negative integer for actual demand.');
      return;
    }
    setBusyAction(`actual-${logId}`);
    setErrorBanner(null);
    setStatusBanner(null);
    try {
      await apiFetch('/api/ml/actuals', {
        method: 'POST',
        body: JSON.stringify({ log_id: logId, actual_demand: val }),
      });
      setStatusBanner(
        `Recorded actual demand (${val}) for ${logId}. Ground-truth monitoring metrics updated.`,
      );
      await loadAllAdminData();
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Failed to record actual demand.',
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRunDrift(mode: 'logged' | 'controlled_drift') {
    setBusyAction(`drift-${mode}`);
    setErrorBanner(null);
    setStatusBanner(null);
    try {
      const report = await apiFetch<DriftReport>('/api/ml/drift/analyze', {
        method: 'POST',
        body: JSON.stringify({ mode }),
      });
      setStatusBanner(
        `Drift analysis (${report.report_id}) finished: ${report.overall_status} · max PSI ${report.max_psi.toFixed(3)} · ${report.drifted_features_count} drifted feature(s).`,
      );
      await loadAllAdminData();
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Drift analysis failed.',
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleTriggerRetraining(opts: {
    triggerType: 'manual' | 'drift_threshold';
    includeControlledDriftBatch?: boolean;
    simulateUnderfitCandidate?: boolean;
  }) {
    setBusyAction('retrain');
    setErrorBanner(null);
    setStatusBanner(null);
    try {
      const res = await apiFetch<{
        job: RetrainingJobRow;
        candidateModel: ModelVersionRow | null;
      }>('/api/ml/retrain', {
        method: 'POST',
        body: JSON.stringify({
          triggerType: opts.triggerType,
          algorithm: retrainAlgo,
          includeControlledDriftBatch: Boolean(opts.includeControlledDriftBatch),
          simulateUnderfitCandidate: Boolean(opts.simulateUnderfitCandidate),
        }),
      });
      setStatusBanner(
        `Retraining job ${res.job.job_id}: ${res.job.status} — ${res.job.decision_reason}`,
      );
      await loadAllAdminData();
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Retraining execution failed.',
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handlePromoteModel(versionId: string) {
    setBusyAction(`promote-${versionId}`);
    setErrorBanner(null);
    setStatusBanner(null);
    try {
      await apiFetch(`/api/ml/models/${versionId}/promote`, {
        method: 'POST',
        body: JSON.stringify({
          reason: 'Promoted via Admin Model Registry Governance console.',
        }),
      });
      setStatusBanner(
        `Model ${versionId} promoted to Production. Serving cache invalidated immediately.`,
      );
      await loadAllAdminData();
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Model promotion blocked.',
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRollbackModel(targetVersionId?: string) {
    setBusyAction('rollback');
    setErrorBanner(null);
    setStatusBanner(null);
    try {
      const res = await apiFetch<{ restored: ModelVersionRow }>(
        '/api/ml/models/rollback',
        {
          method: 'POST',
          body: JSON.stringify({
            targetVersionId,
            reason: 'Admin rollback via Model Registry governance.',
          }),
        },
      );
      setStatusBanner(
        `Production serving rolled back to v${res.restored.version_number} (${res.restored.version_id}).`,
      );
      await loadAllAdminData();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Rollback failed.');
    } finally {
      setBusyAction(null);
    }
  }

  if (!isAdmin) {
    return (
      <section className="max-w-4xl mx-auto px-4 sm:px-6 py-14">
        <div className="bg-white border border-[#E7E0D6] rounded-lg p-8 space-y-5">
          <div className="space-y-2">
            <p className="font-mono text-xs uppercase tracking-widest text-[#C45D30]">
              Role-Based Access Control · Admin & MLOps Center
            </p>
            <h1 className="font-serif text-3xl font-semibold text-[#1C1814]">
              Admin Authorization Required
            </h1>
            <p className="text-sm text-[#6B6257] leading-relaxed">
              This console governs all 19 marketplace operations, category
              commission rates, chef payouts, prediction monitoring, data drift
              PSI/KS-tests, automated retraining, model promotion, and rollback.
              Sign in with your administrator passcode (or complete first-run
              admin setup) to continue.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              onClick={onRequireAdminSignIn}
              className="px-5 py-2.5 text-sm font-semibold rounded-md bg-[#C45D30] text-white hover:bg-[#AE4E24] transition-colors cursor-pointer"
            >
              Admin Sign In / Setup
            </button>
          </div>
        </div>
      </section>
    );
  }

  const finance = overview?.finance;
  const pendingChefs =
    overview?.chefs.filter((c) => c.verification_status === 'pending') ?? [];

  // Compute pending payable per chef from paid orders minus settled payouts
  const chefBalanceMap = new Map<
    string,
    { chefName: string; earned: number; settled: number; ordersCount: number }
  >();
  if (overview) {
    for (const c of overview.chefs) {
      chefBalanceMap.set(c.chef_id, {
        chefName: c.full_name,
        earned: 0,
        settled: 0,
        ordersCount: 0,
      });
    }
    for (const o of overview.orders) {
      if (o.payment_status === 'paid') {
        const cur = chefBalanceMap.get(o.chef_id) ?? {
          chefName: o.chef_name,
          earned: 0,
          settled: 0,
          ordersCount: 0,
        };
        cur.earned += o.chef_payout_inr;
        cur.ordersCount += 1;
        chefBalanceMap.set(o.chef_id, cur);
      }
    }
    for (const p of overview.payouts) {
      if (p.status === 'settled') {
        const cur = chefBalanceMap.get(p.chef_id);
        if (cur) cur.settled += p.amount_inr;
      }
    }
  }

  // Marketplace Analytics aggregations
  const ordersByCuisine = new Map<string, { count: number; gov: number }>();
  const ordersByLocality = new Map<string, number>();
  const ordersBySlot = new Map<string, number>();
  if (overview) {
    for (const o of overview.orders) {
      const cEntry = ordersByCuisine.get(o.cuisine) ?? { count: 0, gov: 0 };
      cEntry.count += o.quantity;
      cEntry.gov += o.gross_amount_inr;
      ordersByCuisine.set(o.cuisine, cEntry);

      ordersByLocality.set(
        o.delivery_locality,
        (ordersByLocality.get(o.delivery_locality) ?? 0) + 1,
      );
      ordersBySlot.set(o.meal_slot, (ordersBySlot.get(o.meal_slot) ?? 0) + 1);
    }
  }
  const maxCuisineGov = Math.max(
    1,
    ...Array.from(ordersByCuisine.values()).map((v) => v.gov),
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Left Navigation Rail (All 19 Sections) */}
        <aside className="w-full lg:w-64 shrink-0 bg-white border border-[#E7E0D6] rounded-lg p-3 lg:sticky lg:top-20">
          <div className="px-3 py-2 border-b border-[#E7E0D6] mb-2 flex items-center justify-between">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-widest text-[#C45D30]">
                19-Module Console
              </p>
              <p className="font-serif text-base font-semibold text-[#1C1814]">
                Admin & MLOps
              </p>
            </div>
            <button
              type="button"
              onClick={loadAllAdminData}
              disabled={loading}
              title="Refresh live telemetry"
              className="p-1.5 rounded border border-[#E7E0D6] text-[#6B6257] hover:text-[#1C1814] hover:border-[#C45D30] cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
              />
            </button>
          </div>

          <div className="space-y-4">
            {SIDEBAR_GROUPS.map((grp) => (
              <div key={grp.group} className="space-y-1">
                <p className="px-3 text-[10px] font-mono uppercase tracking-wider text-[#8C8275]">
                  {grp.group}
                </p>
                <div className="space-y-0.5">
                  {grp.items.map((item) => {
                    const active = section === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSection(item.id)}
                        className={`w-full text-left px-3 py-1.5 text-xs rounded-md transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#F4EFE6] text-[#1C1814] font-semibold'
                            : 'text-[#6B6257] hover:bg-[#FAF7F2] hover:text-[#1C1814]'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </aside>

        {/* Main Content Workspace */}
        <div className="flex-1 min-w-0 space-y-6 w-full">
          {statusBanner && (
            <div className="bg-[#EEF5EE] border border-[#BFD8BF] text-[#1F5320] rounded-md px-4 py-3 text-xs flex items-center justify-between gap-3">
              <span>{statusBanner}</span>
              <button
                type="button"
                onClick={() => setStatusBanner(null)}
                className="font-mono text-[11px] underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {errorBanner && (
            <div className="bg-[#FDF1EE] border border-[#E7BFB5] text-[#94331A] rounded-md px-4 py-3 text-xs flex items-center justify-between gap-3">
              <span>{errorBanner}</span>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                className="font-mono text-[11px] underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* 1. PLATFORM OVERVIEW */}
          {section === 'overview' && overview && finance && (
            <div className="space-y-6">
              <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <p className="font-mono text-xs uppercase tracking-widest text-[#C45D30]">
                    Executive Operations Summary
                  </p>
                  <h1 className="font-serif text-3xl font-semibold text-[#1C1814]">
                    Platform Overview
                  </h1>
                </div>
                <p className="font-mono text-[11px] text-[#6B6257]">
                  Production Model:{' '}
                  <span className="text-[#1C1814] font-semibold">
                    {prodModel
                      ? `v${prodModel.version_number} (${prodModel.algorithm})`
                      : 'None'}
                  </span>
                </p>
              </header>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-[#E7E0D6] rounded-lg p-5 space-y-1">
                  <p className="text-xs text-[#6B6257]">Gross Order Value</p>
                  <p className="font-serif text-2xl font-semibold tabular-nums text-[#1C1814]">
                    {formatInr(finance.grossOrderValueInr)}
                  </p>
                  <p className="font-mono text-[11px] text-[#6B6257] tabular-nums">
                    {finance.completedAndPaidOrders} paid ·{' '}
                    {finance.demoSeedOrdersCount} demo seed
                  </p>
                </div>
                <div className="bg-white border border-[#E7E0D6] rounded-lg p-5 space-y-1">
                  <p className="text-xs text-[#6B6257]">Operating Profit</p>
                  <p className="font-serif text-2xl font-semibold tabular-nums text-[#1C1814]">
                    {formatInr(finance.operatingProfitInr)}
                  </p>
                  <p className="font-mono text-[11px] text-[#6B6257] tabular-nums">
                    Commission {formatInr(finance.platformCommissionRevenueInr)}
                  </p>
                </div>
                <div className="bg-white border border-[#E7E0D6] rounded-lg p-5 space-y-1">
                  <p className="text-xs text-[#6B6257]">Home Chef Partners</p>
                  <p className="font-serif text-2xl font-semibold tabular-nums text-[#1C1814]">
                    {overview.chefs.length}
                  </p>
                  <p className="font-mono text-[11px] text-[#C45D30] tabular-nums">
                    {pendingChefs.length} pending verification
                  </p>
                </div>
                <div className="bg-white border border-[#E7E0D6] rounded-lg p-5 space-y-1">
                  <p className="text-xs text-[#6B6257]">Production ML RMSE</p>
                  <p className="font-serif text-2xl font-semibold tabular-nums text-[#1C1814]">
                    {prodModel ? prodModel.test_rmse.toFixed(4) : '—'}
                  </p>
                  <p className="font-mono text-[11px] text-[#6B6257] tabular-nums">
                    R² {prodModel ? prodModel.test_r2.toFixed(4) : '—'} ·{' '}
                    {monitoring?.totalPredictions ?? 0} logs
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-white border border-[#E7E0D6] rounded-lg p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-serif text-xl font-semibold text-[#1C1814]">
                      Action Queue
                    </h2>
                    <ShieldCheck className="w-4 h-4 text-[#C45D30]" />
                  </div>
                  <div className="space-y-3 text-sm">
                    <div className="flex items-center justify-between py-2 border-b border-[#F2ECE2]">
                      <span className="text-[#6B6257]">
                        Pending Chef Verifications
                      </span>
                      <button
                        type="button"
                        onClick={() => setSection('chef_verify')}
                        className="font-mono text-xs text-[#C45D30] underline cursor-pointer tabular-nums"
                      >
                        {pendingChefs.length} review
                      </button>
                    </div>
                    <div className="flex items-center justify-between py-2 border-b border-[#F2ECE2]">
                      <span className="text-[#6B6257]">
                        Automated Retraining Trigger
                      </span>
                      <button
                        type="button"
                        onClick={() => setSection('ml_training')}
                        className="font-mono text-xs text-[#C45D30] underline cursor-pointer"
                      >
                        {triggers?.shouldRetrain
                          ? 'Triggered'
                          : 'Healthy / Idle'}
                      </button>
                    </div>
                    <div className="flex items-center justify-between py-2 border-b border-[#F2ECE2]">
                      <span className="text-[#6B6257]">
                        Latest Data Drift Status
                      </span>
                      <button
                        type="button"
                        onClick={() => setSection('ml_monitoring')}
                        className="font-mono text-xs text-[#1C1814] underline cursor-pointer"
                      >
                        {monitoring?.latestDriftReport
                          ? `${monitoring.latestDriftReport.overall_status} (max PSI ${monitoring.latestDriftReport.max_psi.toFixed(3)})`
                          : 'Not yet run'}
                      </button>
                    </div>
                    <div className="flex items-center justify-between py-2">
                      <span className="text-[#6B6257]">
                        Open Hostel Group Orders
                      </span>
                      <button
                        type="button"
                        onClick={() => setSection('groups')}
                        className="font-mono text-xs text-[#1C1814] underline cursor-pointer tabular-nums"
                      >
                        {overview.groups.length} active
                      </button>
                    </div>
                  </div>
                </div>

                <div className="bg-white border border-[#E7E0D6] rounded-lg p-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-serif text-xl font-semibold text-[#1C1814]">
                      Data Provenance & Transparency
                    </h2>
                    <Database className="w-4 h-4 text-[#C45D30]" />
                  </div>
                  <p className="text-xs text-[#6B6257] leading-relaxed">
                    {finance.transparencyNote}
                  </p>
                  <div className="pt-2 space-y-1.5 text-xs font-mono text-[#6B6257]">
                    <p>
                      ML Training Corpus: synthetic_indore_v1 (chronological
                      held-out split)
                    </p>
                    <p>
                      Ground-Truth Live Accuracy:{' '}
                      {monitoring?.groundTruthMonitoring.status ===
                      'labels_unavailable'
                        ? 'Omitted intentionally (0 actual labels recorded)'
                        : `Evaluated on ${monitoring?.groundTruthMonitoring.labeledCount} labeled log(s)`}
                    </p>
                    <p>
                      Smart Chef Matcher: deterministic_weighted_scoring
                      (transparent rule-based)
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 2. CUSTOMER MANAGEMENT */}
          {section === 'customers' && overview && (
            <div className="bg-white border border-[#E7E0D6] rounded-lg p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-mono text-xs uppercase tracking-widest text-[#C45D30]">
                    Directory
                  </p>
                  <h2 className="font-serif text-2xl font-semibold text-[#1C1814]">
                    Customer Management ({overview.customers.length})
                  </h2>
                </div>
                <Users className="w-5 h-5 text-[#6B6257]" />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E7E0D6] text-[#6B6257] font-mono uppercase">
                    <tr>
                      <th className="py-2.5 pr-4">User ID</th>
                      <th className="py-2.5 pr-4">Name</th>
                      <th className="py-2.5 pr-4">Email</th>
                      <th className="py-2.5 pr-4">Locality</th>
                      <th className="py-2.5">Joined</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2ECE2]">
                    {overview.customers.map((c) => (
                      <tr key={c.user_id}>
                        <td className="py-2.5 pr-4 font-mono text-[11px]">
                          {c.user_id}
                        </td>
                        <td className="py-2.5 pr-4 font-medium text-[#1C1814]">
                          {c.full_name}
                        </td>
                        <td className="py-2.5 pr-4 text-[#6B6257]">{c.email}</td>
                        <td className="py-2.5 pr-4">{c.locality}</td>
                        <td className="py-2.5 font-mono text-[11px] text-[#6B6257]">
                          {c.created_at.slice(0, 10)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 3. CHEF APPLICATION MANAGEMENT */}
          {section === 'chef_apps' && overview && (
            <div className="bg-white border border-[#E7E0D6] rounded-lg p-6 space-y-4">
              <div>
                <p className="font-mono text-xs uppercase tracking-widest text-[#C45D30]">
                  Partner Onboarding
                </p>
                <h2 className="font-serif text-2xl font-semibold text-[#1C1814]">
                  Chef Applications & Partners ({overview.chefs.length})
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E7E0D6] text-[#6B6257] font-mono uppercase">
                    <tr>
                      <th className="py-2.5 pr-4">Chef</th>
                      <th className="py-2.5 pr-4">Origin / Locality</th>
                      <th className="py-2.5 pr-4">Cuisines</th>
                      <th className="py-2.5 pr-4">Capacity</th>
                      <th className="py-2.5 pr-4">FSSAI</th>
                      <th className="py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2ECE2]">
                    {overview.chefs.map((c) => (
                      <tr key={c.chef_id}>
                        <td className="py-2.5 pr-4">
                          <div className="font-medium text-[#1C1814]">
                            {c.full_name}
                          </div>
                          <div className="font-mono text-[10px] text-[#6B6257]">
                            {c.chef_id}
                            {c.is_demo_seed ? ' · DEMO SEED' : ''}
                          </div>
                        </td>
                        <td className="py-2.5 pr-4">
                          {c.hometown}, {c.state} · {c.locality}
                        </td>
                        <td className="py-2.5 pr-4 text-[#6B6257]">
                          {c.cuisine_specialties.join(', ')}
                        </td>
                        <td className="py-2.5 pr-4 tabular-nums">
                          {c.remaining_capacity} / {c.kitchen_capacity}
                        </td>
                        <td className="py-2.5 pr-4 font-mono text-[11px]">
                          {c.fssai_number}
                        </td>
                        <td className="py-2.5 font-mono text-[11px] uppercase">
                          <span
                            className={
                              c.verification_status === 'verified'
                                ? 'text-[#2D6A4F]'
                                : c.verification_status === 'rejected'
                                  ? 'text-[#94331A]'
                                  : 'text-[#C45D30]'
                            }
                          >
                            {c.verification_status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 4. CHEF VERIFICATION */}
          {section === 'chef_verify' && overview && (
            <div className="space-y-4">
              <div>
                <p className="font-mono text-xs uppercase tracking-widest text-[#C45D30]">
                  Trust & Hygiene Gate
                </p>
                <h2 className="font-serif text-2xl font-semibold text-[#1C1814]">
                  Chef Verification Queue
                </h2>
              </div>
              <div className="grid grid-cols-1 gap-4">
                {overview.chefs.map((c) => (
                  <div
                    key={c.chef_id}
                    className="bg-white border border-[#E7E0D6] rounded-lg p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-3">
                        <h3 className="font-serif text-lg font-semibold text-[#1C1814]">
                          {c.full_name}
                        </h3>
                        <span className="font-mono text-[11px] uppercase text-[#C45D30]">
                          {c.verification_status}
                        </span>
                      </div>
                      <p className="text-xs text-[#6B6257]">
                        {c.locality}, Indore · Hometown: {c.hometown} · FSSAI:{' '}
                        <span className="font-mono">{c.fssai_number}</span>
                      </p>
                      <p className="text-xs text-[#6B6257]">
                        Specialties: {c.cuisine_specialties.join(', ')} · Notes:{' '}
                        {c.verification_notes}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                      <input
                        type="text"
                        placeholder="Verification note..."
                        value={chefVerifyNote[c.chef_id] ?? ''}
                        onChange={(e) =>
                          setChefVerifyNote((prev) => ({
                            ...prev,
                            [c.chef_id]: e.target.value,
                          }))
                        }
                        className="px-3 py-1.5 text-xs border border-[#E7E0D6] rounded-md bg-[#FAF7F2]"
                      />
                      <button
                        type="button"
                        disabled={busyAction === `verify-${c.chef_id}`}
                        onClick={() => handleVerifyChef(c.chef_id, 'verified')}
                        className="px-3.5 py-1.5 text-xs font-semibold rounded-md bg-[#2D6A4F] text-white hover:bg-[#23543E] cursor-pointer"
                      >
                        Verify
                      </button>
                      <button
                        type="button"
                        disabled={busyAction === `verify-${c.chef_id}`}
                        onClick={() => handleVerifyChef(c.chef_id, 'rejected')}
                        className="px-3.5 py-1.5 text-xs font-medium rounded-md border border-[#E7E0D6] text-[#94331A] hover:bg-[#FDF1EE] cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 5. MENU MODERATION */}
          {section === 'menu_mod' && overview && (
            <div className="bg-white border border-[#E7E0D6] rounded-lg p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-mono text-xs uppercase tracking-widest text-[#C45D30]">
                    Catalog Governance
                  </p>
                  <h2 className="font-serif text-2xl font-semibold text-[#1C1814]">
                    Menu Moderation ({overview.dishes.length} dishes)
                  </h2>
                </div>
                <UtensilsCrossed className="w-5 h-5 text-[#6B6257]" />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E7E0D6] text-[#6B6257] font-mono uppercase">
                    <tr>
                      <th className="py-2.5 pr-4">Dish</th>
                      <th className="py-2.5 pr-4">Chef</th>
                      <th className="py-2.5 pr-4">Cuisine</th>
                      <th className="py-2.5 pr-4">Price</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2ECE2]">
                    {overview.dishes.map((d) => (
                      <tr key={d.dish_id}>
                        <td className="py-2.5 pr-4">
                          <div className="font-medium text-[#1C1814]">
                            {d.dish_name}
                          </div>
                          <div className="font-mono text-[10px] text-[#6B6257]">
                            {d.dish_id} ·{' '}
                            {d.is_jain_supported ? 'Jain OK' : 'Veg'}
                          </div>
                        </td>
                        <td className="py-2.5 pr-4">{d.chef_name}</td>
                        <td className="py-2.5 pr-4">{d.cuisine}</td>
                        <td className="py-2.5 pr-4 tabular-nums">
                          {formatInr(d.price_inr)}
                        </td>
                        <td className="py-2.5 pr-4 font-mono text-[11px] uppercase">
                          <span
                            className={
                              d.is_available ? 'text-[#2D6A4F]' : 'text-[#94331A]'
                            }
                          >
                            {d.is_available ? 'Active' : 'Paused'}
                          </span>
                        </td>
                        <td className="py-2.5">
                          <button
                            type="button"
                            disabled={busyAction === `dish-${d.dish_id}`}
                            onClick={() =>
                              handleToggleDish(d.dish_id, d.is_available)
                            }
                            className="px-3 py-1 text-[11px] font-medium rounded border border-[#E7E0D6] hover:border-[#C45D30] cursor-pointer"
                          >
                            {d.is_available ? 'Pause Dish' : 'Activate'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 6. ORDER MANAGEMENT */}
          {section === 'orders' && overview && (
            <div className="bg-white border border-[#E7E0D6] rounded-lg p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-mono text-xs uppercase tracking-widest text-[#C45D30]">
                    Fulfillment Ledger
                  </p>
                  <h2 className="font-serif text-2xl font-semibold text-[#1C1814]">
                    Order Management ({overview.orders.length})
                  </h2>
                </div>
                <Package className="w-5 h-5 text-[#6B6257]" />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E7E0D6] text-[#6B6257] font-mono uppercase">
                    <tr>
                      <th className="py-2.5 pr-4">Order</th>
                      <th className="py-2.5 pr-4">Customer · Chef</th>
                      <th className="py-2.5 pr-4">Dish & Qty</th>
                      <th className="py-2.5 pr-4">Gross</th>
                      <th className="py-2.5 pr-4">Payment / Status</th>
                      <th className="py-2.5">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2ECE2]">
                    {overview.orders.map((o) => (
                      <tr key={o.order_id}>
                        <td className="py-2.5 pr-4">
                          <div className="font-mono text-[11px]">{o.order_id}</div>
                          <div className="font-mono text-[10px] text-[#6B6257]">
                            {o.order_date} · {o.meal_slot}
                            {o.is_demo_seed ? ' · DEMO SEED' : ''}
                          </div>
                        </td>
                        <td className="py-2.5 pr-4">
                          <div>{o.customer_name}</div>
                          <div className="text-[#6B6257]">{o.chef_name}</div>
                        </td>
                        <td className="py-2.5 pr-4 tabular-nums">
                          {o.dish_name} × {o.quantity}
                        </td>
                        <td className="py-2.5 pr-4 tabular-nums">
                          {formatInr(o.gross_amount_inr)}
                        </td>
                        <td className="py-2.5 pr-4 font-mono text-[11px] uppercase">
                          {o.payment_status} · {o.order_status}
                        </td>
                        <td className="py-2.5">
                          {o.payment_status === 'paid' && (
                            <button
                              type="button"
                              disabled={busyAction === `refund-${o.order_id}`}
                              onClick={() => handleRefundOrder(o.order_id)}
                              className="px-2.5 py-1 text-[11px] rounded border border-[#E7E0D6] text-[#94331A] hover:bg-[#FDF1EE] cursor-pointer"
                            >
                              Refund
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 7. SUBSCRIPTION MANAGEMENT */}
          {section === 'subscriptions' && overview && (
            <div className="bg-white border border-[#E7E0D6] rounded-lg p-6 space-y-4">
              <div>
                <p className="font-mono text-xs uppercase tracking-widest text-[#C45D30]">
                  Recurring Tiffins
                </p>
                <h2 className="font-serif text-2xl font-semibold text-[#1C1814]">
                  Subscription Management ({overview.subscriptions.length})
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E7E0D6] text-[#6B6257] font-mono uppercase">
                    <tr>
                      <th className="py-2.5 pr-4">Sub ID</th>
                      <th className="py-2.5 pr-4">Customer · Chef</th>
                      <th className="py-2.5 pr-4">Plan & Diet</th>
                      <th className="py-2.5 pr-4">Meals Remaining</th>
                      <th className="py-2.5 pr-4">Paid</th>
                      <th className="py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2ECE2]">
                    {overview.subscriptions.map((s) => (
                      <tr key={s.sub_id}>
                        <td className="py-2.5 pr-4 font-mono text-[11px]">
                          {s.sub_id}
                        </td>
                        <td className="py-2.5 pr-4">
                          <div>{s.customer_name}</div>
                          <div className="text-[#6B6257]">
                            {s.chef_name} · {s.delivery_locality}
                          </div>
                        </td>
                        <td className="py-2.5 pr-4 uppercase font-mono text-[11px]">
                          {s.plan_type} · {s.dietary_preference}
                        </td>
                        <td className="py-2.5 pr-4 tabular-nums">
                          {s.remaining_meals} / {s.total_meals}
                        </td>
                        <td className="py-2.5 pr-4 tabular-nums">
                          {formatInr(s.price_paid_inr)}
                        </td>
                        <td className="py-2.5 font-mono text-[11px] uppercase">
                          {s.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 8. CUSTOM FOOD REQUESTS */}
          {section === 'cravings' && overview && (
            <div className="bg-white border border-[#E7E0D6] rounded-lg p-6 space-y-4">
              <div>
                <p className="font-mono text-xs uppercase tracking-widest text-[#C45D30]">
                  Make My Craving Workflow
                </p>
                <h2 className="font-serif text-2xl font-semibold text-[#1C1814]">
                  Custom Food Requests ({overview.cravings.length})
                </h2>
              </div>
              <div className="space-y-3">
                {overview.cravings.map((cr) => (
                  <div
                    key={cr.craving_id}
                    className="border border-[#E7E0D6] rounded-md p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-serif text-base font-semibold text-[#1C1814]">
                          {cr.dish_name}
                        </span>{' '}
                        <span className="text-xs text-[#6B6257]">
                          · {cr.cuisine} · {cr.quantity} portions ·{' '}
                          {cr.delivery_locality} ({cr.preferred_date},{' '}
                          {cr.meal_slot})
                        </span>
                      </div>
                      <span className="font-mono text-[11px] uppercase text-[#C45D30]">
                        {cr.status} · payment: {cr.payment_status}
                      </span>
                    </div>
                    <p className="text-xs text-[#6B6257]">
                      Proposals received: {cr.proposals.length}
                      {cr.proposals.length > 0 &&
                        ` — ${cr.proposals
                          .map(
                            (p) =>
                              `${p.chef_name} (${formatInr(p.proposed_price_inr)}, ${p.status})`,
                          )
                          .join(' | ')}`}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 9. GROUP ORDER MANAGEMENT */}
          {section === 'groups' && overview && (
            <div className="bg-white border border-[#E7E0D6] rounded-lg p-6 space-y-4">
              <div>
                <p className="font-mono text-xs uppercase tracking-widest text-[#C45D30]">
                  Hostel & PG Clusters
                </p>
                <h2 className="font-serif text-2xl font-semibold text-[#1C1814]">
                  Group Order Management ({overview.groups.length})
                </h2>
              </div>
              <div className="space-y-3">
                {overview.groups.map((g) => (
                  <div
                    key={g.group_id}
                    className="border border-[#E7E0D6] rounded-md p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-serif text-lg font-semibold text-[#1C1814]">
                          {g.hostel_name} · {g.locality}
                        </p>
                        <p className="font-mono text-[11px] text-[#6B6257]">
                          {g.group_id} · {g.order_date} ({g.meal_slot}) ·{' '}
                          {g.participantCount} student(s) · {g.totalPortions}{' '}
                          portions
                        </p>
                      </div>
                      <div className="text-right font-mono text-xs tabular-nums">
                        <p>Subtotal: {formatInr(g.subtotalInr)}</p>
                        <p className="text-[#2D6A4F]">
                          Split Savings: {formatInr(g.estimatedSavingsInr)}
                        </p>
                      </div>
                    </div>
                    {g.chefPrepSummary.length > 0 && (
                      <p className="text-xs text-[#6B6257]">
                        Combined Chef Prep:{' '}
                        {g.chefPrepSummary
                          .map(
                            (cp) =>
                              `${cp.dishName} (${cp.chefName}) × ${cp.combinedQuantity}`,
                          )
                          .join(' · ')}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 10. PAYMENT TRACKING */}
          {section === 'payments' && overview && (
            <div className="bg-white border border-[#E7E0D6] rounded-lg p-6 space-y-4">
              <div>
                <p className="font-mono text-xs uppercase tracking-widest text-[#C45D30]">
                  Gateway Settlement Audit
                </p>
                <h2 className="font-serif text-2xl font-semibold text-[#1C1814]">
                  Payment Tracking
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E7E0D6] text-[#6B6257] font-mono uppercase">
                    <tr>
                      <th className="py-2.5 pr-4">Order ID</th>
                      <th className="py-2.5 pr-4">Gross Amount</th>
                      <th className="py-2.5 pr-4">Gateway Fee</th>
                      <th className="py-2.5 pr-4">Commission</th>
                      <th className="py-2.5 pr-4">Chef Share</th>
                      <th className="py-2.5">Payment State</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2ECE2]">
                    {overview.orders.map((o) => (
                      <tr key={o.order_id}>
                        <td className="py-2.5 pr-4 font-mono text-[11px]">
                          {o.order_id}
                        </td>
                        <td className="py-2.5 pr-4 tabular-nums">
                          {formatInr(o.gross_amount_inr)}
                        </td>
                        <td className="py-2.5 pr-4 tabular-nums">
                          {formatInr(o.payment_gateway_fee_inr)}
                        </td>
                        <td className="py-2.5 pr-4 tabular-nums">
                          {formatInr(o.commission_inr)} (
                          {Math.round(o.commission_rate * 100)}%)
                        </td>
                        <td className="py-2.5 pr-4 tabular-nums">
                          {formatInr(o.chef_payout_inr)}
                        </td>
                        <td className="py-2.5 font-mono text-[11px] uppercase">
                          <span
                            className={
                              o.payment_status === 'paid'
                                ? 'text-[#2D6A4F]'
                                : 'text-[#94331A]'
                            }
                          >
                            {o.payment_status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 11. CHEF PAYOUT MANAGEMENT */}
          {section === 'payouts' && overview && (
            <div className="space-y-5">
              <div className="bg-white border border-[#E7E0D6] rounded-lg p-6 space-y-4">
                <div>
                  <p className="font-mono text-xs uppercase tracking-widest text-[#C45D30]">
                    Partner Earnings Settlement
                  </p>
                  <h2 className="font-serif text-2xl font-semibold text-[#1C1814]">
                    Chef Payout Balances
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E7E0D6] text-[#6B6257] font-mono uppercase">
                      <tr>
                        <th className="py-2.5 pr-4">Chef</th>
                        <th className="py-2.5 pr-4">Paid Orders</th>
                        <th className="py-2.5 pr-4">Total Earned</th>
                        <th className="py-2.5 pr-4">Settled</th>
                        <th className="py-2.5 pr-4">Pending Payable</th>
                        <th className="py-2.5">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2ECE2]">
                      {Array.from(chefBalanceMap.entries()).map(
                        ([cid, bal]) => {
                          const pending = Math.max(0, bal.earned - bal.settled);
                          return (
                            <tr key={cid}>
                              <td className="py-2.5 pr-4">
                                <div className="font-medium text-[#1C1814]">
                                  {bal.chefName}
                                </div>
                                <div className="font-mono text-[10px] text-[#6B6257]">
                                  {cid}
                                </div>
                              </td>
                              <td className="py-2.5 pr-4 tabular-nums">
                                {bal.ordersCount}
                              </td>
                              <td className="py-2.5 pr-4 tabular-nums">
                                {formatInr(bal.earned)}
                              </td>
                              <td className="py-2.5 pr-4 tabular-nums">
                                {formatInr(bal.settled)}
                              </td>
                              <td className="py-2.5 pr-4 font-semibold tabular-nums text-[#C45D30]">
                                {formatInr(pending)}
                              </td>
                              <td className="py-2.5">
                                <button
                                  type="button"
                                  disabled={
                                    pending <= 0 ||
                                    busyAction === `payout-${cid}`
                                  }
                                  onClick={() => handleSettlePayout(cid)}
                                  className="px-3 py-1 text-[11px] font-semibold rounded bg-[#C45D30] text-white disabled:opacity-40 cursor-pointer"
                                >
                                  Settle Payout
                                </button>
                              </td>
                            </tr>
                          );
                        },
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-white border border-[#E7E0D6] rounded-lg p-6 space-y-3">
                <h3 className="font-serif text-lg font-semibold text-[#1C1814]">
                  Settled Payout History ({overview.payouts.length})
                </h3>
                {overview.payouts.length === 0 ? (
                  <p className="text-xs text-[#6B6257]">
                    No payouts settled yet.
                  </p>
                ) : (
                  <div className="space-y-2 text-xs">
                    {overview.payouts.map((p) => (
                      <div
                        key={p.payout_id}
                        className="flex items-center justify-between py-2 border-b border-[#F2ECE2]"
                      >
                        <span>
                          <span className="font-mono">{p.payout_id}</span> ·{' '}
                          {p.chef_name} ({p.orders_covered_count} orders)
                        </span>
                        <span className="font-mono font-semibold tabular-nums">
                          {formatInr(p.amount_inr)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 12. REFUND MANAGEMENT */}
          {section === 'refunds' && overview && (
            <div className="bg-white border border-[#E7E0D6] rounded-lg p-6 space-y-4">
              <div>
                <p className="font-mono text-xs uppercase tracking-widest text-[#C45D30]">
                  Dispute & Cancellation Control
                </p>
                <h2 className="font-serif text-2xl font-semibold text-[#1C1814]">
                  Refund Management
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E7E0D6] text-[#6B6257] font-mono uppercase">
                    <tr>
                      <th className="py-2.5 pr-4">Order ID</th>
                      <th className="py-2.5 pr-4">Customer</th>
                      <th className="py-2.5 pr-4">Gross</th>
                      <th className="py-2.5 pr-4">Refunded</th>
                      <th className="py-2.5 pr-4">State</th>
                      <th className="py-2.5">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2ECE2]">
                    {overview.orders
                      .filter(
                        (o) =>
                          o.payment_status === 'refunded' ||
                          o.payment_status === 'paid',
                      )
                      .map((o) => (
                        <tr key={o.order_id}>
                          <td className="py-2.5 pr-4 font-mono text-[11px]">
                            {o.order_id}
                          </td>
                          <td className="py-2.5 pr-4">{o.customer_name}</td>
                          <td className="py-2.5 pr-4 tabular-nums">
                            {formatInr(o.gross_amount_inr)}
                          </td>
                          <td className="py-2.5 pr-4 tabular-nums">
                            {formatInr(o.refund_inr)}
                          </td>
                          <td className="py-2.5 pr-4 font-mono text-[11px] uppercase">
                            {o.payment_status}
                          </td>
                          <td className="py-2.5">
                            {o.payment_status === 'paid' ? (
                              <button
                                type="button"
                                disabled={busyAction === `refund-${o.order_id}`}
                                onClick={() => handleRefundOrder(o.order_id)}
                                className="px-3 py-1 text-[11px] rounded border border-[#E7E0D6] text-[#94331A] hover:bg-[#FDF1EE] cursor-pointer"
                              >
                                Issue Full Refund
                              </button>
                            ) : (
                              <span className="font-mono text-[11px] text-[#6B6257]">
                                Settled
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 13. FINANCIAL MANAGEMENT */}
          {section === 'finance' && finance && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-mono text-xs uppercase tracking-widest text-[#C45D30]">
                    Unit Economics & Ledger
                  </p>
                  <h2 className="font-serif text-2xl font-semibold text-[#1C1814]">
                    Financial Management
                  </h2>
                </div>
                <DollarSign className="w-5 h-5 text-[#C45D30]" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-[#E7E0D6] rounded-lg p-5">
                  <p className="text-xs text-[#6B6257]">Gross Order Value</p>
                  <p className="font-serif text-2xl font-semibold tabular-nums mt-1">
                    {formatInr(finance.grossOrderValueInr)}
                  </p>
                </div>
                <div className="bg-white border border-[#E7E0D6] rounded-lg p-5">
                  <p className="text-xs text-[#6B6257]">Commission Revenue</p>
                  <p className="font-serif text-2xl font-semibold tabular-nums mt-1">
                    {formatInr(finance.platformCommissionRevenueInr)}
                  </p>
                </div>
                <div className="bg-white border border-[#E7E0D6] rounded-lg p-5">
                  <p className="text-xs text-[#6B6257]">Contribution Margin</p>
                  <p className="font-serif text-2xl font-semibold tabular-nums mt-1">
                    {formatInr(finance.contributionMarginInr)}
                  </p>
                </div>
                <div className="bg-white border border-[#E7E0D6] rounded-lg p-5">
                  <p className="text-xs text-[#6B6257]">Operating Profit</p>
                  <p className="font-serif text-2xl font-semibold tabular-nums mt-1 text-[#2D6A4F]">
                    {formatInr(finance.operatingProfitInr)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white border border-[#E7E0D6] rounded-lg p-6 space-y-3">
                  <h3 className="font-serif text-lg font-semibold text-[#1C1814]">
                    P&L Breakdown (SQLite Ledger)
                  </h3>
                  <div className="space-y-2 text-xs tabular-nums">
                    <div className="flex justify-between py-1.5 border-b border-[#F2ECE2]">
                      <span className="text-[#6B6257]">
                        Chef Payouts (Direct Partner Share)
                      </span>
                      <span>{formatInr(finance.chefPayoutsInr)}</span>
                    </div>
                    <div className="flex justify-between py-1.5 border-b border-[#F2ECE2]">
                      <span className="text-[#6B6257]">Delivery Expenses</span>
                      <span>{formatInr(finance.deliveryExpensesInr)}</span>
                    </div>
                    <div className="flex justify-between py-1.5 border-b border-[#F2ECE2]">
                      <span className="text-[#6B6257]">
                        Packaging Expenses
                      </span>
                      <span>{formatInr(finance.packagingExpensesInr)}</span>
                    </div>
                    <div className="flex justify-between py-1.5 border-b border-[#F2ECE2]">
                      <span className="text-[#6B6257]">
                        Payment Gateway Fees
                      </span>
                      <span>{formatInr(finance.paymentGatewayFeesInr)}</span>
                    </div>
                    <div className="flex justify-between py-1.5 border-b border-[#F2ECE2]">
                      <span className="text-[#6B6257]">
                        Discounts & Refunds
                      </span>
                      <span>
                        {formatInr(finance.discountsInr + finance.refundsInr)}
                      </span>
                    </div>
                    <div className="flex justify-between py-1.5">
                      <span className="text-[#6B6257]">
                        Operating Expenses (Demo Hosting & QA)
                      </span>
                      <span>{formatInr(finance.operatingExpensesInr)}</span>
                    </div>
                  </div>
                </div>

                <div className="bg-white border border-[#E7E0D6] rounded-lg p-6 space-y-4">
                  <div>
                    <h3 className="font-serif text-lg font-semibold text-[#1C1814]">
                      Category Commission Rules (5% – 40%)
                    </h3>
                    <p className="text-xs text-[#6B6257]">
                      Changes persist in SQLite and govern all subsequent
                      orders.
                    </p>
                  </div>
                  <div className="space-y-3">
                    {finance.commissionConfig.map((cfg) => (
                      <div
                        key={cfg.category}
                        className="flex items-center justify-between gap-3 py-2 border-b border-[#F2ECE2]"
                      >
                        <div>
                          <p className="font-mono text-xs font-medium text-[#1C1814]">
                            {cfg.category}
                          </p>
                          <p className="text-[11px] text-[#6B6257] tabular-nums">
                            Pkg {formatInr(cfg.packaging_fee_inr)} · Del{' '}
                            {formatInr(cfg.delivery_cost_inr)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={5}
                            max={40}
                            value={commissionEdits[cfg.category] ?? 20}
                            onChange={(e) =>
                              setCommissionEdits((prev) => ({
                                ...prev,
                                [cfg.category]: Number(e.target.value),
                              }))
                            }
                            className="w-20 px-2.5 py-1 text-xs font-mono border border-[#E7E0D6] rounded bg-[#FAF7F2] tabular-nums"
                          />
                          <span className="text-xs text-[#6B6257]">%</span>
                          <button
                            type="button"
                            disabled={busyAction === `comm-${cfg.category}`}
                            onClick={() => handleUpdateCommission(cfg.category)}
                            className="px-3 py-1 text-xs font-semibold rounded bg-[#1C1814] text-white hover:bg-[#332C26] cursor-pointer"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 14. MARKETPLACE ANALYTICS */}
          {section === 'analytics' && overview && finance && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-mono text-xs uppercase tracking-widest text-[#C45D30]">
                    Demand & Segment Telemetry
                  </p>
                  <h2 className="font-serif text-2xl font-semibold text-[#1C1814]">
                    Marketplace Analytics
                  </h2>
                </div>
                <BarChart3 className="w-5 h-5 text-[#C45D30]" />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white border border-[#E7E0D6] rounded-lg p-6 space-y-4">
                  <h3 className="font-serif text-lg font-semibold text-[#1C1814]">
                    Revenue by Regional Cuisine
                  </h3>
                  <div className="space-y-3">
                    {Array.from(ordersByCuisine.entries()).map(
                      ([cuisine, data]) => {
                        const pct = Math.round(
                          (data.gov / maxCuisineGov) * 100,
                        );
                        return (
                          <div key={cuisine} className="space-y-1">
                            <div className="flex justify-between text-xs tabular-nums">
                              <span className="font-medium text-[#1C1814]">
                                {cuisine} ({data.count} portions)
                              </span>
                              <span className="font-mono text-[#6B6257]">
                                {formatInr(data.gov)}
                              </span>
                            </div>
                            <div className="h-2 bg-[#F4EFE6] rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#C45D30] rounded-full"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      },
                    )}
                  </div>
                </div>

                <div className="bg-white border border-[#E7E0D6] rounded-lg p-6 space-y-4">
                  <h3 className="font-serif text-lg font-semibold text-[#1C1814]">
                    Indore Locality & Slot Distribution
                  </h3>
                  <div className="space-y-3 text-xs">
                    <div>
                      <p className="font-mono text-[11px] uppercase text-[#6B6257] mb-2">
                        Orders by Indore Locality
                      </p>
                      <div className="grid grid-cols-2 gap-2 tabular-nums">
                        {Array.from(ordersByLocality.entries()).map(
                          ([loc, cnt]) => (
                            <div
                              key={loc}
                              className="flex justify-between px-3 py-2 bg-[#FAF7F2] rounded border border-[#E7E0D6]"
                            >
                              <span>{loc}</span>
                              <span className="font-mono font-semibold">
                                {cnt}
                              </span>
                            </div>
                          ),
                        )}
                      </div>
                    </div>
                    <div>
                      <p className="font-mono text-[11px] uppercase text-[#6B6257] mb-2">
                        Orders by Meal Slot
                      </p>
                      <div className="grid grid-cols-3 gap-2 tabular-nums">
                        {Array.from(ordersBySlot.entries()).map(
                          ([slot, cnt]) => (
                            <div
                              key={slot}
                              className="flex justify-between px-3 py-2 bg-[#FAF7F2] rounded border border-[#E7E0D6]"
                            >
                              <span className="capitalize">{slot}</span>
                              <span className="font-mono font-semibold">
                                {cnt}
                              </span>
                            </div>
                          ),
                        )}
                      </div>
                    </div>
                    <p className="text-[11px] text-[#6B6257] pt-1">
                      Live paid orders: {finance.livePaidOrdersCount} ·
                      Demonstration seed orders: {finance.demoSeedOrdersCount}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 15. ML INTELLIGENCE CENTER */}
          {section === 'ml_center' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-mono text-xs uppercase tracking-widest text-[#C45D30]">
                    Taste Intelligence Engine
                  </p>
                  <h2 className="font-serif text-2xl font-semibold text-[#1C1814]">
                    ML Intelligence Center
                  </h2>
                </div>
                <Cpu className="w-5 h-5 text-[#C45D30]" />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Active Production Model & Feature Importances */}
                <div className="bg-white border border-[#E7E0D6] rounded-lg p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-serif text-lg font-semibold text-[#1C1814]">
                      Active Demand Forecaster
                    </h3>
                    <span className="font-mono text-[11px] uppercase text-[#2D6A4F]">
                      {prodModel ? `v${prodModel.version_number} PROD` : '—'}
                    </span>
                  </div>
                  {prodModel && (
                    <>
                      <div className="grid grid-cols-3 gap-3 text-xs tabular-nums">
                        <div className="bg-[#FAF7F2] border border-[#E7E0D6] rounded p-3">
                          <p className="text-[#6B6257]">Holdout MAE</p>
                          <p className="font-mono text-base font-semibold">
                            {prodModel.test_mae.toFixed(4)}
                          </p>
                        </div>
                        <div className="bg-[#FAF7F2] border border-[#E7E0D6] rounded p-3">
                          <p className="text-[#6B6257]">Holdout RMSE</p>
                          <p className="font-mono text-base font-semibold">
                            {prodModel.test_rmse.toFixed(4)}
                          </p>
                        </div>
                        <div className="bg-[#FAF7F2] border border-[#E7E0D6] rounded p-3">
                          <p className="text-[#6B6257]">Holdout R²</p>
                          <p className="font-mono text-base font-semibold">
                            {prodModel.test_r2.toFixed(4)}
                          </p>
                        </div>
                      </div>
                      <div className="space-y-2 pt-2">
                        <p className="font-mono text-[11px] uppercase text-[#6B6257]">
                          Top Feature Importances
                        </p>
                        {prodModel.feature_importances.map((fi) => {
                          const maxImp = Math.max(
                            0.01,
                            prodModel.feature_importances[0]?.importance ?? 1,
                          );
                          const pct = Math.round(
                            (fi.importance / maxImp) * 100,
                          );
                          return (
                            <div key={fi.feature} className="space-y-1">
                              <div className="flex justify-between text-xs font-mono">
                                <span>{fi.feature}</span>
                                <span className="tabular-nums">
                                  {(fi.importance * 100).toFixed(1)}%
                                </span>
                              </div>
                              <div className="h-1.5 bg-[#F4EFE6] rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-[#C45D30]"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>

                {/* Interactive Live Inference Sandbox */}
                <div className="bg-white border border-[#E7E0D6] rounded-lg p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-serif text-lg font-semibold text-[#1C1814]">
                      Live Inference & Waste Sandbox
                    </h3>
                    <Sparkles className="w-4 h-4 text-[#C45D30]" />
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <label className="space-y-1 col-span-2">
                      <span className="text-[#6B6257]">Dish</span>
                      <select
                        value={predDishId}
                        onChange={(e) => setPredDishId(e.target.value)}
                        className="w-full px-3 py-2 border border-[#E7E0D6] rounded bg-[#FAF7F2]"
                      >
                        {(overview?.dishes ?? []).map((d) => (
                          <option key={d.dish_id} value={d.dish_id}>
                            {d.dish_name} ({d.cuisine} · ₹{d.price_inr})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[#6B6257]">Meal Slot</span>
                      <select
                        value={predSlot}
                        onChange={(e) =>
                          setPredSlot(
                            e.target.value as 'breakfast' | 'lunch' | 'dinner',
                          )
                        }
                        className="w-full px-3 py-2 border border-[#E7E0D6] rounded bg-[#FAF7F2]"
                      >
                        <option value="breakfast">Breakfast</option>
                        <option value="lunch">Lunch</option>
                        <option value="dinner">Dinner</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[#6B6257]">Order Date</span>
                      <input
                        type="date"
                        value={predDate}
                        onChange={(e) => setPredDate(e.target.value)}
                        className="w-full px-3 py-2 border border-[#E7E0D6] rounded bg-[#FAF7F2]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[#6B6257]">
                        Rolling 7d Avg Demand
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={200}
                        value={predRolling7d}
                        onChange={(e) =>
                          setPredRolling7d(Number(e.target.value))
                        }
                        className="w-full px-3 py-2 border border-[#E7E0D6] rounded bg-[#FAF7F2] tabular-nums"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[#6B6257]">Confirmed Orders</span>
                      <input
                        type="number"
                        min={0}
                        max={200}
                        value={predConfirmed}
                        onChange={(e) =>
                          setPredConfirmed(Number(e.target.value))
                        }
                        className="w-full px-3 py-2 border border-[#E7E0D6] rounded bg-[#FAF7F2] tabular-nums"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[#6B6257]">Chef Capacity</span>
                      <input
                        type="number"
                        min={5}
                        max={200}
                        value={predCapacity}
                        onChange={(e) =>
                          setPredCapacity(Number(e.target.value))
                        }
                        className="w-full px-3 py-2 border border-[#E7E0D6] rounded bg-[#FAF7F2] tabular-nums"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[#6B6257]">Festival Indicator</span>
                      <select
                        value={predIsFestival}
                        onChange={(e) =>
                          setPredIsFestival(Number(e.target.value) as 0 | 1)
                        }
                        className="w-full px-3 py-2 border border-[#E7E0D6] rounded bg-[#FAF7F2]"
                      >
                        <option value={0}>Regular Day (0)</option>
                        <option value={1}>Festival Surge (1)</option>
                      </select>
                    </label>
                  </div>
                  <button
                    type="button"
                    disabled={busyAction === 'sandbox-predict'}
                    onClick={handleRunPredictionSandbox}
                    className="w-full py-2.5 text-xs font-semibold rounded-md bg-[#C45D30] text-white hover:bg-[#AE4E24] cursor-pointer"
                  >
                    Run Live Prediction & Log to Monitoring
                  </button>

                  {predResult && (
                    <div className="bg-[#FAF7F2] border border-[#E7E0D6] rounded-md p-4 space-y-2 text-xs tabular-nums">
                      <div className="flex justify-between font-semibold text-[#1C1814]">
                        <span>
                          Predicted Demand: {predResult.predicted_quantity}{' '}
                          portions ({predResult.demand_category})
                        </span>
                        <span className="font-mono text-[#C45D30]">
                          {predResult.latency_ms} ms
                        </span>
                      </div>
                      <p className="text-[#6B6257]">
                        90% Prediction Interval: [
                        {predResult.prediction_interval.lower},{' '}
                        {predResult.prediction_interval.upper}] · Recommended
                        Prep: {predResult.recommended_prep_quantity} · Excess
                        Risk: {predResult.overproduction_risk} (
                        {predResult.potential_excess_units} units)
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <div className="bg-white border border-[#E7E0D6] rounded-lg p-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="font-mono text-[11px] uppercase text-[#C45D30]">
                    Module B · Recommender
                  </p>
                  <p className="font-serif text-base font-semibold mt-1">
                    Content-Based Metadata Filtering
                  </p>
                  <p className="text-[#6B6257] mt-1">
                    Matches live customer Veg/Jain filters, budget, slot, and
                    cuisine preferences against active chef menus without
                    fabricating user behavior history.
                  </p>
                </div>
                <div>
                  <p className="font-mono text-[11px] uppercase text-[#C45D30]">
                    Module C · Make My Craving Matcher
                  </p>
                  <p className="font-serif text-base font-semibold mt-1">
                    Deterministic Weighted Scoring (Rule-Based)
                  </p>
                  <p className="text-[#6B6257] mt-1">
                    Scores Indore chefs strictly via cuisine specialty,
                    signature dish overlap, locality distance vs delivery
                    radius, slot availability, and remaining kitchen capacity —
                    explicitly documented as rule-based, not trained ML.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* 16. MODEL MONITORING & DRIFT */}
          {section === 'ml_monitoring' && monitoring && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-xs uppercase tracking-widest text-[#C45D30]">
                    Observability & Statistical Drift
                  </p>
                  <h2 className="font-serif text-2xl font-semibold text-[#1C1814]">
                    Model Monitoring & Drift Detection
                  </h2>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyAction === 'drift-logged'}
                    onClick={() => handleRunDrift('logged')}
                    className="px-3.5 py-2 text-xs font-medium rounded-md border border-[#E7E0D6] bg-white hover:border-[#C45D30] cursor-pointer"
                  >
                    Analyze Live Logs
                  </button>
                  <button
                    type="button"
                    disabled={busyAction === 'drift-controlled_drift'}
                    onClick={() => handleRunDrift('controlled_drift')}
                    className="px-3.5 py-2 text-xs font-semibold rounded-md bg-[#C45D30] text-white hover:bg-[#AE4E24] cursor-pointer"
                  >
                    Simulate Controlled Drift
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-[#E7E0D6] rounded-lg p-4">
                  <p className="text-xs text-[#6B6257]">Logged Predictions</p>
                  <p className="font-serif text-2xl font-semibold tabular-nums mt-1">
                    {monitoring.totalPredictions}
                  </p>
                  <p className="font-mono text-[11px] text-[#6B6257]">
                    {monitoring.successCount} ok · {monitoring.errorCount} err (
                    {monitoring.errorRatePct}%)
                  </p>
                </div>
                <div className="bg-white border border-[#E7E0D6] rounded-lg p-4">
                  <p className="text-xs text-[#6B6257]">Inference Latency</p>
                  <p className="font-serif text-2xl font-semibold tabular-nums mt-1">
                    {monitoring.avgLatencyMs} ms
                  </p>
                  <p className="font-mono text-[11px] text-[#6B6257]">
                    p95: {monitoring.p95LatencyMs} ms
                  </p>
                </div>
                <div className="bg-white border border-[#E7E0D6] rounded-lg p-4">
                  <p className="text-xs text-[#6B6257]">
                    Post-Slot Ground Truth
                  </p>
                  <p className="font-serif text-2xl font-semibold tabular-nums mt-1">
                    {monitoring.groundTruthMonitoring.mae !== null
                      ? `MAE ${monitoring.groundTruthMonitoring.mae.toFixed(2)}`
                      : 'Unlabeled'}
                  </p>
                  <p className="font-mono text-[11px] text-[#6B6257]">
                    {monitoring.groundTruthMonitoring.labeledCount} labeled /{' '}
                    {monitoring.groundTruthMonitoring.unlabeledCount} pending
                  </p>
                </div>
                <div className="bg-white border border-[#E7E0D6] rounded-lg p-4">
                  <p className="text-xs text-[#6B6257]">Latest Max PSI</p>
                  <p className="font-serif text-2xl font-semibold tabular-nums mt-1">
                    {monitoring.latestDriftReport
                      ? monitoring.latestDriftReport.max_psi.toFixed(3)
                      : '—'}
                  </p>
                  <p className="font-mono text-[11px] uppercase text-[#C45D30]">
                    {monitoring.latestDriftReport?.overall_status ??
                      'not_analyzed'}
                  </p>
                </div>
              </div>

              <div className="bg-[#FAF7F2] border border-[#E7E0D6] rounded-md px-4 py-3 text-xs text-[#6B6257] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-[#C45D30] shrink-0 mt-0.5" />
                <span>{monitoring.groundTruthMonitoring.note}</span>
              </div>

              {/* Latest Drift Feature Table */}
              {driftReports.length > 0 && (
                <div className="bg-white border border-[#E7E0D6] rounded-lg p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-serif text-lg font-semibold text-[#1C1814]">
                        Latest Drift Report ({driftReports[0].report_id})
                      </h3>
                      <p className="text-xs text-[#6B6257]">
                        Reference: {driftReports[0].reference_source} (n=
                        {driftReports[0].reference_count}) vs Current:{' '}
                        {driftReports[0].current_source} (n=
                        {driftReports[0].current_count})
                      </p>
                    </div>
                    <span className="font-mono text-xs uppercase text-[#C45D30]">
                      {driftReports[0].overall_status}
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#E7E0D6] text-[#6B6257] font-mono uppercase">
                        <tr>
                          <th className="py-2 pr-4">Feature</th>
                          <th className="py-2 pr-4">PSI</th>
                          <th className="py-2 pr-4">KS Stat / p-val</th>
                          <th className="py-2 pr-4">Status</th>
                          <th className="py-2">Detail</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F2ECE2]">
                        {driftReports[0].feature_reports.map((fr) => (
                          <tr key={fr.feature}>
                            <td className="py-2 pr-4 font-mono">{fr.feature}</td>
                            <td className="py-2 pr-4 font-mono tabular-nums">
                              {fr.psi.toFixed(4)}
                            </td>
                            <td className="py-2 pr-4 font-mono tabular-nums">
                              {typeof fr.ksStatistic === 'number'
                                ? `${fr.ksStatistic.toFixed(3)} (p=${fr.ksPValue?.toFixed(3)})`
                                : 'Categorical'}
                            </td>
                            <td className="py-2 pr-4 font-mono uppercase">
                              <span
                                className={
                                  fr.drifted
                                    ? 'text-[#94331A] font-semibold'
                                    : 'text-[#2D6A4F]'
                                }
                              >
                                {fr.status}
                              </span>
                            </td>
                            <td className="py-2 text-[#6B6257]">{fr.detail}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Production Logs + Delayed Actuals Labeling */}
              <div className="bg-white border border-[#E7E0D6] rounded-lg p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-serif text-lg font-semibold text-[#1C1814]">
                    Production Prediction Logs & Ground-Truth Labeling
                  </h3>
                  <Activity className="w-4 h-4 text-[#C45D30]" />
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E7E0D6] text-[#6B6257] font-mono uppercase">
                      <tr>
                        <th className="py-2 pr-4">Log ID</th>
                        <th className="py-2 pr-4">Dish / Slot</th>
                        <th className="py-2 pr-4">Predicted</th>
                        <th className="py-2 pr-4">Actual</th>
                        <th className="py-2 pr-4">Latency</th>
                        <th className="py-2">Record Actual</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2ECE2]">
                      {predictionLogs.map((l) => (
                        <tr key={l.log_id}>
                          <td className="py-2 pr-4 font-mono text-[11px]">
                            {l.log_id}
                          </td>
                          <td className="py-2 pr-4">
                            {l.status === 'success'
                              ? `${l.dish_id} · ${l.meal_slot}`
                              : `ERR: ${l.error_message}`}
                          </td>
                          <td className="py-2 pr-4 tabular-nums">
                            {l.predicted_quantity ?? '—'}
                          </td>
                          <td className="py-2 pr-4 tabular-nums font-semibold">
                            {l.actual_demand ?? 'Pending'}
                          </td>
                          <td className="py-2 pr-4 font-mono tabular-nums">
                            {l.latency_ms} ms
                          </td>
                          <td className="py-2">
                            {l.status === 'success' && (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="number"
                                  min={0}
                                  placeholder="Qty"
                                  value={actualInputs[l.log_id] ?? ''}
                                  onChange={(e) =>
                                    setActualInputs((prev) => ({
                                      ...prev,
                                      [l.log_id]: e.target.value,
                                    }))
                                  }
                                  className="w-16 px-2 py-1 text-xs border border-[#E7E0D6] rounded bg-[#FAF7F2] tabular-nums"
                                />
                                <button
                                  type="button"
                                  disabled={busyAction === `actual-${l.log_id}`}
                                  onClick={() => handleRecordActual(l.log_id)}
                                  className="px-2.5 py-1 text-[11px] font-medium rounded bg-[#1C1814] text-white cursor-pointer"
                                >
                                  Save
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 17. MODEL REGISTRY */}
          {section === 'ml_registry' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-xs uppercase tracking-widest text-[#C45D30]">
                    Version Governance & Rollback
                  </p>
                  <h2 className="font-serif text-2xl font-semibold text-[#1C1814]">
                    Model Registry ({models.length} versions)
                  </h2>
                </div>
                <button
                  type="button"
                  disabled={busyAction === 'rollback'}
                  onClick={() => handleRollbackModel()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md border border-[#E7E0D6] bg-white hover:border-[#C45D30] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Rollback to Previous Version
                </button>
              </div>

              <div className="bg-white border border-[#E7E0D6] rounded-lg p-6">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E7E0D6] text-[#6B6257] font-mono uppercase">
                      <tr>
                        <th className="py-2.5 pr-4">Version</th>
                        <th className="py-2.5 pr-4">Algorithm</th>
                        <th className="py-2.5 pr-4">Status</th>
                        <th className="py-2.5 pr-4">MAE / RMSE / R²</th>
                        <th className="py-2.5 pr-4">Baseline RMSE</th>
                        <th className="py-2.5">Governance Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2ECE2]">
                      {models.map((m) => (
                        <tr key={m.version_id}>
                          <td className="py-3 pr-4">
                            <div className="font-mono font-semibold text-[#1C1814]">
                              v{m.version_number}
                            </div>
                            <div className="font-mono text-[10px] text-[#6B6257]">
                              {m.version_id}
                            </div>
                          </td>
                          <td className="py-3 pr-4 font-mono text-[11px]">
                            {m.algorithm}
                          </td>
                          <td className="py-3 pr-4 font-mono text-[11px] uppercase">
                            <span
                              className={
                                m.status === 'Production'
                                  ? 'text-[#2D6A4F] font-semibold'
                                  : m.status === 'Rejected'
                                    ? 'text-[#94331A]'
                                    : 'text-[#6B6257]'
                              }
                            >
                              {m.status}
                            </span>
                          </td>
                          <td className="py-3 pr-4 font-mono tabular-nums">
                            {m.test_mae.toFixed(3)} / {m.test_rmse.toFixed(3)} /{' '}
                            {m.test_r2.toFixed(3)}
                          </td>
                          <td className="py-3 pr-4 font-mono tabular-nums text-[#6B6257]">
                            {m.baseline_rmse.toFixed(3)}
                          </td>
                          <td className="py-3">
                            {(m.status === 'Validated' ||
                              m.status === 'Archived') && (
                              <button
                                type="button"
                                disabled={
                                  busyAction === `promote-${m.version_id}`
                                }
                                onClick={() => handlePromoteModel(m.version_id)}
                                className="px-3 py-1 text-[11px] font-semibold rounded bg-[#C45D30] text-white hover:bg-[#AE4E24] cursor-pointer"
                              >
                                Promote to Production
                              </button>
                            )}
                            {m.status === 'Production' && (
                              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#2D6A4F]">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Active Serving
                              </span>
                            )}
                            {m.status === 'Rejected' && (
                              <span className="font-mono text-[11px] text-[#94331A]">
                                Blocked by Gate
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 18. TRAINING HISTORY & AUTOMATED RETRAINING */}
          {section === 'ml_training' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-mono text-xs uppercase tracking-widest text-[#C45D30]">
                    Champion-Challenger Pipeline
                  </p>
                  <h2 className="font-serif text-2xl font-semibold text-[#1C1814]">
                    Automated Retraining & Experiment Runs
                  </h2>
                </div>
                <GitBranch className="w-5 h-5 text-[#C45D30]" />
              </div>

              <div className="bg-white border border-[#E7E0D6] rounded-lg p-6 space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h3 className="font-serif text-lg font-semibold text-[#1C1814]">
                      Retraining Trigger Evaluator & Manual Controls
                    </h3>
                    <p className="text-xs text-[#6B6257]">
                      Evaluates challenger vs champion on the exact same
                      chronological holdout test set before allowing promotion.
                    </p>
                  </div>
                  <select
                    value={retrainAlgo}
                    onChange={(e) =>
                      setRetrainAlgo(
                        e.target.value as 'gradient_boosting' | 'random_forest',
                      )
                    }
                    className="px-3 py-2 text-xs border border-[#E7E0D6] rounded bg-[#FAF7F2]"
                  >
                    <option value="gradient_boosting">
                      Gradient Boosting Trees
                    </option>
                    <option value="random_forest">Random Forest</option>
                  </select>
                </div>

                {triggers && (
                  <div className="bg-[#FAF7F2] border border-[#E7E0D6] rounded-md p-4 text-xs space-y-1">
                    <p className="font-mono">
                      Trigger Recommended:{' '}
                      <span className="font-semibold text-[#C45D30]">
                        {triggers.shouldRetrain ? 'YES' : 'NO'}
                      </span>{' '}
                      · PSI Threshold: {triggers.psiThreshold} · Latest Max
                      PSI:{' '}
                      {triggers.latestMaxPsi !== null
                        ? triggers.latestMaxPsi.toFixed(3)
                        : '—'}{' '}
                      · Labeled Logs: {triggers.labeledProductionLogs}/
                      {triggers.minLabeledRowsForTrigger}
                    </p>
                    {triggers.reasons.length > 0 && (
                      <p className="text-[#6B6257]">
                        Reasons: {triggers.reasons.join(' | ')}
                      </p>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    disabled={busyAction === 'retrain'}
                    onClick={() =>
                      handleTriggerRetraining({
                        triggerType: 'drift_threshold',
                        includeControlledDriftBatch: true,
                      })
                    }
                    className="px-4 py-2 text-xs font-semibold rounded-md bg-[#C45D30] text-white hover:bg-[#AE4E24] cursor-pointer"
                  >
                    {busyAction === 'retrain'
                      ? 'Training Challenger...'
                      : 'Retrain with Controlled Drift Batch'}
                  </button>
                  <button
                    type="button"
                    disabled={busyAction === 'retrain'}
                    onClick={() =>
                      handleTriggerRetraining({
                        triggerType: 'manual',
                        includeControlledDriftBatch: false,
                      })
                    }
                    className="px-4 py-2 text-xs font-medium rounded-md border border-[#E7E0D6] bg-white hover:border-[#C45D30] cursor-pointer"
                  >
                    Manual Retrain (Baseline Corpus)
                  </button>
                  <button
                    type="button"
                    disabled={busyAction === 'retrain'}
                    onClick={() =>
                      handleTriggerRetraining({
                        triggerType: 'manual',
                        includeControlledDriftBatch: true,
                        simulateUnderfitCandidate: true,
                      })
                    }
                    className="px-4 py-2 text-xs font-medium rounded-md border border-[#E7E0D6] text-[#94331A] hover:bg-[#FDF1EE] cursor-pointer"
                  >
                    Test Quality Gate Rejection (Underfit)
                  </button>
                </div>
              </div>

              <div className="bg-white border border-[#E7E0D6] rounded-lg p-6 space-y-4">
                <h3 className="font-serif text-lg font-semibold text-[#1C1814]">
                  Automated Retraining Jobs ({jobs.length})
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E7E0D6] text-[#6B6257] font-mono uppercase">
                      <tr>
                        <th className="py-2 pr-4">Job ID</th>
                        <th className="py-2 pr-4">Trigger</th>
                        <th className="py-2 pr-4">Status</th>
                        <th className="py-2 pr-4">Champ vs Chal RMSE</th>
                        <th className="py-2">Decision</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2ECE2]">
                      {jobs.map((j) => (
                        <tr key={j.job_id}>
                          <td className="py-2 pr-4 font-mono text-[11px]">
                            {j.job_id}
                          </td>
                          <td className="py-2 pr-4 font-mono text-[11px]">
                            {j.trigger_type}
                          </td>
                          <td className="py-2 pr-4 font-mono text-[11px] uppercase">
                            {j.status}
                          </td>
                          <td className="py-2 pr-4 font-mono tabular-nums">
                            {j.champion_holdout_rmse?.toFixed(3) ?? '—'} vs{' '}
                            {j.challenger_holdout_rmse?.toFixed(3) ?? '—'}
                          </td>
                          <td className="py-2 text-[#6B6257]">
                            {j.decision_reason}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-white border border-[#E7E0D6] rounded-lg p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-serif text-lg font-semibold text-[#1C1814]">
                    Experiment Tracking Runs ({runs.length})
                  </h3>
                  <TrendingUp className="w-4 h-4 text-[#C45D30]" />
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E7E0D6] text-[#6B6257] font-mono uppercase">
                      <tr>
                        <th className="py-2 pr-4">Run ID</th>
                        <th className="py-2 pr-4">Algorithm</th>
                        <th className="py-2 pr-4">Train / Test</th>
                        <th className="py-2 pr-4">Test MAE</th>
                        <th className="py-2 pr-4">Test RMSE</th>
                        <th className="py-2 pr-4">Test R²</th>
                        <th className="py-2">Duration</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2ECE2]">
                      {runs.map((r) => (
                        <tr key={r.run_id}>
                          <td className="py-2 pr-4 font-mono text-[11px]">
                            {r.run_id}
                          </td>
                          <td className="py-2 pr-4 font-mono text-[11px]">
                            {r.algorithm}
                          </td>
                          <td className="py-2 pr-4 tabular-nums">
                            {r.train_count} / {r.test_count}
                          </td>
                          <td className="py-2 pr-4 font-mono tabular-nums">
                            {r.test_mae.toFixed(4)}
                          </td>
                          <td className="py-2 pr-4 font-mono tabular-nums">
                            {r.test_rmse.toFixed(4)}
                          </td>
                          <td className="py-2 pr-4 font-mono tabular-nums">
                            {r.test_r2.toFixed(4)}
                          </td>
                          <td className="py-2 font-mono tabular-nums text-[#6B6257]">
                            {r.training_duration_ms} ms
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 19. SYSTEM LOGS & AUDIT EVENTS */}
          {section === 'audit_logs' && overview && (
            <div className="bg-white border border-[#E7E0D6] rounded-lg p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-mono text-xs uppercase tracking-widest text-[#C45D30]">
                    Immutable Traceability
                  </p>
                  <h2 className="font-serif text-2xl font-semibold text-[#1C1814]">
                    System & MLOps Audit Events ({overview.auditEvents.length})
                  </h2>
                </div>
                <FileText className="w-5 h-5 text-[#6B6257]" />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E7E0D6] text-[#6B6257] font-mono uppercase">
                    <tr>
                      <th className="py-2 pr-4">Timestamp</th>
                      <th className="py-2 pr-4">Event Type</th>
                      <th className="py-2 pr-4">Actor</th>
                      <th className="py-2 pr-4">Target</th>
                      <th className="py-2">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2ECE2]">
                    {overview.auditEvents.map((ev) => (
                      <tr key={ev.event_id}>
                        <td className="py-2 pr-4 font-mono text-[11px] text-[#6B6257]">
                          {ev.created_at.replace('T', ' ').slice(0, 19)}
                        </td>
                        <td className="py-2 pr-4 font-mono text-[11px] text-[#C45D30]">
                          {ev.event_type}
                        </td>
                        <td className="py-2 pr-4">{ev.actor}</td>
                        <td className="py-2 pr-4 font-mono text-[11px]">
                          {ev.target_id}
                        </td>
                        <td className="py-2 font-mono text-[11px] text-[#6B6257] max-w-md truncate">
                          {ev.details_json}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {loading && !overview && (
            <div className="bg-white border border-[#E7E0D6] rounded-lg p-12 text-center text-sm text-[#6B6257] flex items-center justify-center gap-2">
              <Layers className="w-4 h-4 animate-pulse text-[#C45D30]" />
              Loading Admin & Taste Intelligence telemetry...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
