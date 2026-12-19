import { boardQuote, estimate, replacements, type Plan } from "./domain";
import type { Props } from "./Furnish";

type BudgetProps = Pick<
  Props,
  "s" | "plan" | "T" | "N" | "money" | "size" | "nav" | "commit"
> & {
  apply: (plan: Plan) => void;
  undo: () => void;
  canUndo: boolean;
  addToBag: (ids: number[]) => Promise<void>;
};

export function RoomBudget({
  s,
  plan,
  T,
  N,
  money,
  size,
  nav,
  commit,
  apply,
  undo,
  canUndo,
  addToBag,
}: BudgetProps) {
  const quote = estimate(s, plan);
  const ids = plan.items.map((item) => item.id);
  const stock = boardQuote(s, ids);
  const balance =
    plan.budget === undefined ? undefined : plan.budget - quote.cost;
  return (
    <section className="roomBudget">
      <h1>{T("تجهيز الغرفة حسب الميزانية", "Room budget planner")}</h1>
      <p>
        {N(plan.w)} × {N(plan.d)} {T("سم · أسعار تجريبية", "cm · demo prices")}
      </p>
      <button onClick={() => nav("/home-plan")}>{T("تأثيث البيت", "Furnish home")}</button>
      <div className="budget">
        <label>
          {T("ميزانية الأثاث (ر.س.)", "Furniture budget (SAR)")}
          <input
            type="number"
            min="0"
            max="1000000"
            step=".01"
            value={plan.budget === undefined ? "" : plan.budget / 100}
            onChange={(e) => {
              const value = e.target.value;
              if (+value >= 0 && +value <= 1000000)
                apply({
                  ...plan,
                  budget: value === "" ? undefined : Math.round(+value * 100),
                });
            }}
          />
        </label>
        <div className="row">
          {T("تكلفة القطع", "Furniture cost")}
          {money(quote.cost)}
        </div>
        <div className="row">
          {T("الشحن", "Shipping")}
          {money(quote.shipping)}
        </div>
        <div className="row">
          {T("الإجمالي", "Total")}
          {money(quote.total)}
        </div>
        {balance !== undefined && (
          <strong className="row" aria-live="polite">
            {balance < 0
              ? T("فوق الميزانية", "Over budget")
              : T("المتبقي", "Remaining")}
            {money(Math.abs(balance))}
          </strong>
        )}
      </div>
      {!ids.length && (
        <p>
          {T(
            "أضف قطعًا إلى المخطط لبدء قائمة الشراء.",
            "Add furniture to your room plan to start a shopping list.",
          )}
        </p>
      )}
      {plan.items.map((item, index) => {
        const product = s.db[item.id];
        const options = replacements(s, plan, index).filter(
          (option) => option.allowed && option.after.cost < quote.cost,
        );
        const suggestion = options[0];
        return (
          <article className="budget" key={index}>
            <div className="row">
              <strong>{product.name[+s.en]}</strong>
              {money(product.price)}
            </div>
            <p>{size(product)}</p>
            {stock.unavailable.includes(item.id) && (
              <p role="alert">
                {T("الكمية غير متاحة", "Quantity unavailable")}
              </p>
            )}
            {suggestion ? (
              <>
                <p>
                  {T(
                    "بديل موفّر يناسب الغرفة",
                    "Lower-cost alternative fitting the room",
                  )}
                </p>
                <div className="row">
                  <strong>{suggestion.v.name[+s.en]}</strong>
                  {money(suggestion.v.price)}
                </div>
                <p>
                  {size(suggestion.v)} · {T("التوفير", "Savings")}{" "}
                  {money(quote.cost - suggestion.after.cost)}
                </p>
                <button onClick={() => apply(suggestion.next)}>
                  {T("استبدال القطعة", "Replace piece")}
                </button>
              </>
            ) : (
              <p>
                {T(
                  "لا يوجد بديل موفّر مناسب حاليًا.",
                  "No fitting lower-cost alternative currently.",
                )}
              </p>
            )}
          </article>
        );
      })}
      <div className="actions">
        <button onClick={() => nav("/studio")}>
          {T("مخطط الغرفة", "Room planner")}
        </button>
        <button disabled={!canUndo} onClick={undo}>
          {T("تراجع", "Undo")}
        </button>
        <button
          onClick={() => {
            s.plan = structuredClone(plan);
            commit(T("حُفظ المخطط", "Plan saved"));
          }}
        >
          {T("حفظ المخطط", "Save plan")}
        </button>
        <button
          className="primary"
          disabled={!ids.length || !!stock.unavailable.length}
          onClick={() => void addToBag(ids)}
        >
          {T("أكمل السلة بالقطع الناقصة", "Add missing units to bag")}
        </button>
      </div>
    </section>
  );
}
