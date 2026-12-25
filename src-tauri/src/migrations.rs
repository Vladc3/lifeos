use tauri_plugin_sql::{Migration, MigrationKind};

/// Every file in `migrations/` must be listed here (checked by the test below).
/// Never edit a migration once committed: add a new file (plan F1, D2).
pub fn migrations() -> Vec<Migration> {
    vec![
        Migration {
            version: 1,
            description: "settings",
            sql: include_str!("../migrations/0001_settings.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "finance",
            sql: include_str!("../migrations/0002_finance.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 3,
            description: "default_categories",
            sql: include_str!("../migrations/0003_default_categories.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 4,
            description: "habits",
            sql: include_str!("../migrations/0004_habits.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 5,
            description: "recurring",
            sql: include_str!("../migrations/0005_recurring.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 6,
            description: "goals",
            sql: include_str!("../migrations/0006_goals.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 7,
            description: "investments",
            sql: include_str!("../migrations/0007_investments.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 8,
            description: "today",
            sql: include_str!("../migrations/0008_today.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 9,
            description: "weekly_reviews",
            sql: include_str!("../migrations/0009_weekly_reviews.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 10,
            description: "accounts",
            sql: include_str!("../migrations/0010_accounts.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 11,
            description: "journal",
            sql: include_str!("../migrations/0011_journal.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 12,
            description: "delete",
            sql: include_str!("../migrations/0012_delete.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 13,
            description: "everyday",
            sql: include_str!("../migrations/0013_everyday.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 14,
            description: "new_defaults",
            sql: include_str!("../migrations/0014_new_defaults.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 15,
            description: "at_most",
            sql: include_str!("../migrations/0015_at_most.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 16,
            description: "week_total",
            sql: include_str!("../migrations/0016_week_total.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 17,
            description: "refund",
            sql: include_str!("../migrations/0017_refund.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 18,
            description: "events",
            sql: include_str!("../migrations/0018_events.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 19,
            description: "overnight",
            sql: include_str!("../migrations/0019_overnight.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 20,
            description: "reminders",
            sql: include_str!("../migrations/0020_reminders.sql"),
            kind: MigrationKind::Up,
        },
    ]
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn every_migration_file_is_registered_in_order_with_its_content() {
        let dir = concat!(env!("CARGO_MANIFEST_DIR"), "/migrations");
        let mut files: Vec<(i64, String, String)> = fs::read_dir(dir)
            .expect("migrations dir")
            .map(|entry| {
                entry
                    .expect("dir entry")
                    .file_name()
                    .into_string()
                    .expect("utf-8 name")
            })
            .filter(|name| name.ends_with(".sql"))
            .map(|name| {
                let (number, rest) = name.split_once('_').expect("file name is NNNN_popis.sql");
                let sql = fs::read_to_string(format!("{dir}/{name}")).expect("readable migration");
                (
                    number.parse().expect("NNNN is a number"),
                    rest.trim_end_matches(".sql").to_owned(),
                    sql,
                )
            })
            .collect();
        files.sort();

        let registered: Vec<(i64, String, String)> = migrations()
            .iter()
            .map(|m| (m.version, m.description.to_owned(), m.sql.to_owned()))
            .collect();

        assert_eq!(registered, files);
    }
}
