import { type LedgerEntry, validateEntry } from '../../finance/src/ledger.ts';
import { ValidationError } from '../../shared/src/index.ts';
import type { Env, SalesDb } from './store.ts';

interface StatementLine extends LedgerEntry {
  campaign?: string;
  offerId?: string;
  channel?: string;
  creative?: string;
  country?: string;
  ai?: {
    model: string;
    agent: string;
    workflow: string;
    billing: 'api' | 'subscription';
    calls: number;
    tokens: number | null;
    estimateCents: number | null;
    result: string;
  };
}
function date(d: string) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(d) ||
    !Number.isFinite(Date.parse(d)) ||
    new Date(d).toISOString().slice(0, 10) !== d
  )
    throw new ValidationError('Data inválida');
}
const tag = (x: unknown) => typeof x === 'string' && /^[a-zA-Z0-9._:/-]{1,120}$/.test(x);
const natural = (n: number) => Number.isSafeInteger(n) && n >= 0;
/** Importação atômica em teste. O extrato confirma um lançamento existente ou documenta um custo.
 * Divergências não sobrescrevem valores. Receita exige pedido. */
export function importStatement(db: SalesDb, env: Env, lines: StatementLine[]) {
  if (env !== 'teste' || !Array.isArray(lines) || !lines.length || lines.length > 10000)
    throw new ValidationError('Somente lotes de teste com 1 a 10000 linhas');
  return db.tx(() => {
    let costs = 0;
    for (const line of lines) {
      const e = validateEntry(line);
      date(e.occurredOn);
      if (e.settledOn) date(e.settledOn);
      if (
        !tag(e.id) ||
        !natural(e.amountCents) ||
        e.source.length > 160 ||
        [e.productId, line.campaign, line.offerId, line.channel, line.creative].some(
          (x) => x != null && !tag(x),
        ) ||
        (line.country != null && !/^[A-Z]{2}$/.test(line.country))
      )
        throw new ValidationError('Identificação de extrato inválida');
      const a = line.ai;
      if (
        a &&
        (e.category !== 'ai_cost' ||
          !['api', 'subscription'].includes(a.billing) ||
          ![a.agent, a.model, a.workflow, a.result].every(tag) ||
          ![a.calls, a.tokens ?? 0, a.estimateCents ?? 0].every(natural))
      )
        throw new ValidationError('Detalhes de IA inválidos');
      const found = db.get<{
        amount_cents: number;
        category: string;
        currency: string;
        product_id: string | null;
        occurred_on: string;
        settled_on: string | null;
      }>('SELECT * FROM sales_ledger WHERE id=? AND environment=?', e.id, env);
      const now = new Date().toISOString();
      if (found) {
        if (
          found.amount_cents !== e.amountCents ||
          found.category !== e.category ||
          found.currency !== e.currency ||
          found.product_id !== e.productId ||
          found.occurred_on !== e.occurredOn ||
          found.settled_on ||
          !e.settledOn
        )
          throw new ValidationError('Divergência de valor, data, categoria, moeda, produto ou liquidação');
      } else {
        if (
          !e.id.startsWith('cost:') ||
          ['gross_revenue', 'refund', 'chargeback', 'platform_fee'].includes(e.category)
        )
          throw new ValidationError('Exige lançamento do pedido ou custo com prefixo cost:');
        db.run(
          'INSERT INTO sales_ledger (id,occurred_on,settled_on,category,amount_cents,currency,product_id,offer_id,campaign,source,environment,recorded_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
          e.id,
          e.occurredOn,
          null,
          e.category,
          e.amountCents,
          e.currency,
          e.productId,
          line.offerId ?? null,
          line.campaign ?? null,
          e.source,
          env,
          now,
        );
        costs++;
      }
      if (!e.settledOn && !line.channel && !line.creative && !line.country && !a) continue;
      db.run(
        'INSERT INTO statement_matches(environment,entry_id,source,settled_on,channel,creative,country,details,recorded_at,stage) VALUES (?,?,?,?,?,?,?,?,?,?)',
        env,
        e.id,
        e.source,
        e.settledOn,
        line.channel ?? null,
        line.creative ?? null,
        line.country ?? null,
        JSON.stringify(
          a
            ? {
                agent: a.agent,
                model: a.model,
                workflow: a.workflow,
                billing: a.billing,
                calls: a.calls,
                tokens: a.tokens ?? null,
                estimateCents: a.estimateCents ?? null,
                result: a.result,
              }
            : {},
        ),
        now,
        e.settledOn ? 'paid' : 'open',
      );
    }
    db.audit('cli', 'statement', null, JSON.stringify({ environment: env, lines: lines.length, costs }));
    return { lines: lines.length, costs };
  });
}
