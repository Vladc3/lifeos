import type { Account } from "../../db/accounts";

/** FIN-13: one account out of the offered ones. `empty` adds a choice without any. */
export function AccountSelect(props: {
  label: string;
  accounts: Account[];
  value: string;
  empty?: string;
  onChange: (id: string) => void;
}) {
  return (
    <label className="block">
      <span className="label">{props.label}</span>
      <select
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        className="field"
      >
        {props.empty && <option value="">{props.empty}</option>}
        {props.accounts.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>
    </label>
  );
}
