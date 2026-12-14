import type { Db } from "../../db/types";
import { HabitsCard } from "./HabitsCard";
import { TasksCard } from "./TasksCard";

interface Props {
  db: Db;
  today: string;
  dataVersion: number; // bumped after every save and on focus, so cards reload
}

/** Dnes (PRD kap. 3, DNE-01 až DNE-06): the start screen, a grid of cards. */
export function TodayScreen(props: Props) {
  const { db, today, dataVersion } = props;
  return (
    <div className="grid max-w-5xl gap-4 md:grid-cols-2">
      <TasksCard db={db} today={today} dataVersion={dataVersion} />
      <HabitsCard db={db} today={today} dataVersion={dataVersion} />
    </div>
  );
}
