import { sql } from "drizzle-orm";
import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

// Minimal serving set migrated from Postgres (see README + scripts/).
// Raw ETL tables (salaries, ipeds_*, onet_*, bls_*, *_crosswalk, etc.) stay
// in Postgres/the data pipeline; the API never reads them.

// Mirror of Postgres `career_roi` (serving table built by the ETL).
export const careerRoi = sqliteTable(
  "career_roi",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    occupation_code: text("occupation_code").notNull(),
    occupation_name: text("occupation_name"),
    area_code: text("area_code"),
    area_name: text("area_name"),
    annual_median_salary: real("annual_median_salary"),
    education_cost: real("education_cost"),
    years_to_breakeven: integer("years_to_breakeven"),
    roi_percentage: real("roi_percentage"),
    job_zone: integer("job_zone"),
    education_level: text("education_level"),
    // JSONB in Postgres -> JSON text here. Parsed on serialize.
    skills: text("skills"),
    cost_of_living_index: real("cost_of_living_index"),
    adjusted_salary: real("adjusted_salary"),
    industry_code: text("industry_code"),
    industry_name: text("industry_name"),
    demand_rank: integer("demand_rank"),
    avg_annual_openings: integer("avg_annual_openings"),
    projected_growth_percent: real("projected_growth_percent"),
    demand_score: real("demand_score"),
    // O*NET Work Context flags (1/0, NULL=unknown); see 0007 migration and
    // Postgres-side derivation in data/work_context_flags.py.
    desk_based: integer("desk_based"),
    people_facing: integer("people_facing"),
    // Generated flag: 1 for national + state/territory areas (see 0006).
    // Declared generated so drizzle omits it from INSERTs (SQLite computes
    // it); the expression mirrors the migration + export list. Feeds
    // predicate on it so metro rows are never read. Never INSERTed; the
    // export script excludes it from SELECTs.
    feedArea: integer("feed_area").generatedAlwaysAs(sql`area_code IN ('1','2','4','5','6','8','9','10','11','12','13','66','15','16','17','18','19','20','21','22','23','24','25','26','27','28','29','30','31','32','33','34','35','36','37','38','39','40','41','42','72','44','45','46','47','48','99','49','50','78','51','53','54','55','56')`),
    created_at: text("created_at").notNull(),
    updated_at: text("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("index_career_roi_on_unique_key").on(t.occupation_code, t.area_code, t.industry_code),
    index("index_career_roi_on_area_code").on(t.area_code),
    index("index_career_roi_on_area_code_and_roi_percentage").on(t.area_code, t.roi_percentage),
    index("index_career_roi_on_area_code_and_annual_median_salary").on(t.area_code, t.annual_median_salary),
    index("index_career_roi_on_area_code_and_years_to_breakeven").on(t.area_code, t.years_to_breakeven),
    index("index_career_roi_on_area_code_and_demand_score").on(t.area_code, t.demand_score),
    index("index_career_roi_on_roi_percentage").on(t.roi_percentage),
    index("index_career_roi_on_annual_median_salary").on(t.annual_median_salary),
    index("index_career_roi_on_years_to_breakeven").on(t.years_to_breakeven),
  ],
);

// Static state lookup backing GET /api/areas/states (~55 rows).
// Scripted data (see migrations/0003_states_static.sql), refreshed by
// scripts/import_to_d1.sh after every seed. No code path derives states
// from career_roi.
export const states = sqliteTable("states", {
  area_code: text("area_code").primaryKey(),
  area_name: text("area_name").notNull(),
});

// Precomputed feed totals backing pagedRoi (~112 rows: national total,
// national demand total, per-area totals + per-area demand totals).
// See migrations/0004_roi_stats.sql; refreshed by import_to_d1.sh.
export const roiStats = sqliteTable("roi_stats", {
  key: text("key").primaryKey(),
  n: integer("n").notNull(),
});

// Precomputed map aggregates backing GET /api/roi/map_summary (one row per
// state area). See migrations/0005_map_and_demand.sql; filled by the export
// pipeline (map_summary.sql). Empty until seeded — the endpoint falls back
// to the live computation then.
export const roiMapSummary = sqliteTable("roi_map_summary", {
  area_code: text("area_code").primaryKey(),
  n: integer("n").notNull(),
  avgSalary: real("avg_salary"),
  avgAdjusted: real("avg_adjusted"),
  medianRoi: real("median_roi"),
  highRoiCount: integer("high_roi_count").notNull(),
  demandCount: integer("demand_count").notNull(),
  demandAvgRank: real("demand_avg_rank"),
});

// Mirror of Postgres `career_contents` (day-in-the-life narratives + video).
export const careerContents = sqliteTable(
  "career_contents",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    occupation_code: text("occupation_code").notNull(),
    day_in_life_summary: text("day_in_life_summary"),
    day_in_life_full: text("day_in_life_full"),
    video_url: text("video_url"),
    created_at: text("created_at").notNull(),
    updated_at: text("updated_at").notNull(),
  },
  (t) => [uniqueIndex("index_career_contents_on_occupation_code").on(t.occupation_code)],
);

// Mirror of Postgres `salary_occupations` (backing GET /api/careers).
export const salaryOccupations = sqliteTable(
  "salary_occupations",
  {
    occupation_code: text("occupation_code").primaryKey(),
    occupation_name: text("occupation_name"),
    occupation_description: text("occupation_description"),
    display_level: integer("display_level"),
    selectable: text("selectable"),
    sort_sequence: integer("sort_sequence"),
  },
  (t) => [index("index_salary_occupations_on_selectable_and_sort_sequence").on(t.selectable, t.sort_sequence)],
);

// Mirror of Postgres `career_images`. No endpoint reads it yet (same as
// Rails); kept so generated images survive the migration without a later DDL.
export const careerImages = sqliteTable(
  "career_images",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    occupation_code: text("occupation_code").notNull(),
    image_url: text("image_url"),
    prompt_used: text("prompt_used"),
    position: integer("position").notNull(),
    created_at: text("created_at").notNull(),
    updated_at: text("updated_at").notNull(),
  },
  (t) => [uniqueIndex("index_career_images_on_occupation_code_and_position").on(t.occupation_code, t.position)],
);

// Mirror of Postgres `swipes` (user swipe history).
export const swipes = sqliteTable(
  "swipes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    career_id: integer("career_id").references(() => careerRoi.id, {
      onDelete: "set null",
    }),
    user_id: text("user_id"),
    direction: text("direction"),
    feedback: text("feedback"),
    created_at: text("created_at").notNull(),
    updated_at: text("updated_at").notNull(),
  },
  (t) => [
    index("index_swipes_on_user_id").on(t.user_id),
    index("index_swipes_on_user_id_and_direction").on(t.user_id, t.direction),
    index("index_swipes_on_user_id_and_created_at").on(t.user_id, t.created_at),
  ],
);
