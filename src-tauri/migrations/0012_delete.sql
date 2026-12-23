-- SYS-05 (docs/plans/SYS-05-mazani-a-uvod.md): what belongs to a deleted thing goes
-- with it in one statement, so a crash cannot leave half of it. A payment with
-- transactions still cannot be deleted, their reference stops it.
CREATE TRIGGER habits_delete BEFORE DELETE ON habits
BEGIN
  DELETE FROM habit_logs WHERE habit_id = OLD.id;
  DELETE FROM habit_pauses WHERE habit_id = OLD.id;
END;

CREATE TRIGGER goals_delete BEFORE DELETE ON goals
BEGIN
  DELETE FROM goal_deposits WHERE goal_id = OLD.id;
END;

CREATE TRIGGER investments_delete BEFORE DELETE ON investments
BEGIN
  DELETE FROM investment_deposits WHERE investment_id = OLD.id;
END;

CREATE TRIGGER recurring_delete BEFORE DELETE ON recurring
BEGIN
  DELETE FROM recurring_runs WHERE recurring_id = OLD.id;
END;
