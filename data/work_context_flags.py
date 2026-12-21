#!/usr/bin/env python3
"""Derive desk_based / people_facing flags per occupation from O*NET Work
Context (already loaded into onet_data by load.py; Scale ID 'CX', 1-5).

Definitions (CX means, averaged across an occupation's detailed O*NET
variants sharing a base SOC code):
  desk_based     sitting >= 3.5 AND sitting >= standing AND sitting >= walking
                 AND indoors-environmentally-controlled >= 3.0
                 AND outdoors-exposed <= 2.0
  people_facing  contact-with-others >= 4.5

NULL when the underlying elements are missing — notably BLS aggregate rows
(major/minor/broad groups like 11-0000) that have no O*NET detailed-code
match. Unknown stays unknown; filters treat NULL as "not proven".

Used by transform.py (full ETL) and as a standalone backfill for existing
databases:

    python data/work_context_flags.py
"""

import sys

import psycopg2

DB_CONFIG = {
    'dbname': 'careerality',
    'user': 'postgres',
    'password': 'postgres',
    'host': 'localhost',
}


def log(msg):
    print(msg)
    sys.stdout.flush()


def get_connection():
    return psycopg2.connect(**DB_CONFIG)


_ELEMENTS = (
    ("sit", "Spend Time Sitting"),
    ("stand", "Spend Time Standing"),
    ("walk", "Spend Time Walking or Running"),
    ("ind", "Indoors, Environmentally Controlled"),
    ("outd", "Outdoors, Exposed to All Weather Conditions"),
    ("contact", "Contact With Others"),
)

_FLAG_EXPRS = """
    (sit >= 3.5 AND sit >= stand AND sit >= walk AND ind >= 3.0 AND outd <= 2.0) AS desk_based,
    (contact >= 4.5) AS people_facing
"""

_AVERAGES = ",\n        ".join(
    f"AVG(CASE WHEN data->>'Element Name' = '{name}' "
    f"THEN (data->>'Data Value')::NUMERIC END) AS {alias}"
    for alias, name in _ELEMENTS
)

# One row per base SOC code ("15-1252"), flags already applied.
DERIVED_SELECT = f"""
    SELECT base_code, {_FLAG_EXPRS}
    FROM (
        SELECT split_part(data->>'O*NET-SOC Code', '.', 1) AS base_code,
        {_AVERAGES}
        FROM onet_data
        WHERE data_type = 'work_context'
          AND data->>'Scale ID' = 'CX'
        GROUP BY 1
    ) wc
"""


def load_work_context_cache(cursor):
    """Return {base_soc_code: (desk_based, people_facing)} for transform.py."""
    cursor.execute(DERIVED_SELECT)
    return {row[0]: (row[1], row[2]) for row in cursor.fetchall()}


BACKFILL_SQL = f"""
    ALTER TABLE career_roi ADD COLUMN IF NOT EXISTS desk_based BOOLEAN;
    ALTER TABLE career_roi ADD COLUMN IF NOT EXISTS people_facing BOOLEAN;

    UPDATE career_roi cr
    SET desk_based = w.desk_based,
        people_facing = w.people_facing,
        updated_at = NOW()
    FROM ({DERIVED_SELECT}) w
    WHERE split_part(cr.occupation_code, '.', 1) = w.base_code
"""


def main():
    log("Backfilling career_roi work-context flags from O*NET work_context...")
    conn = get_connection()
    cursor = conn.cursor()
    try:
        cursor.execute(BACKFILL_SQL)
        conn.commit()
        cursor.execute(
            "SELECT count(*), count(desk_based), "
            "count(*) FILTER (WHERE desk_based), "
            "count(*) FILTER (WHERE people_facing) FROM career_roi"
        )
        total, known, desk, people = cursor.fetchone()
        log(f"  career_roi rows: {total}; desk_based known: {known} "
            f"(desk: {desk}); people_facing: {people}")
    finally:
        cursor.close()
        conn.close()
    log("Done.")


if __name__ == '__main__':
    main()
