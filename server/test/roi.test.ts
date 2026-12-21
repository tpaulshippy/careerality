import { beforeEach, describe, expect, test } from "vitest";
import type { Client } from "@libsql/client";
import type { AppDb } from "../src/db/client";
import { careerContents, careerRoi, roiMapSummary, roiStats, swipes } from "../src/db/schema";
import { body, createTestDb, testApp, testEnv } from "./setup";

let db: AppDb;
let client: Client;

const stamp = "2026-01-01T00:00:00.000Z";

async function seedRoi(
  occupation_code: string,
  area_code: string,
  extra: Partial<typeof careerRoi.$inferInsert> = {},
) {
  const [row] = await db
    .insert(careerRoi)
    .values({
      occupation_code,
      occupation_name: `Career ${occupation_code}`,
      area_code,
      area_name: `Area ${area_code}`,
      annual_median_salary: 50000,
      education_cost: 10000,
      years_to_breakeven: 2,
      roi_percentage: 10,
      job_zone: 1,
      education_level: "Bachelor's degree",
      cost_of_living_index: 100,
      adjusted_salary: 50000,
      industry_code: "00",
      industry_name: "Industry",
      skills: JSON.stringify(["skill-a"]),
      created_at: stamp,
      updated_at: stamp,
      ...extra,
    })
    .returning({ id: careerRoi.id });
  return row!.id;
}

beforeEach(async () => {
  ({ db, client } = await createTestDb());
  // Migrations seed summary cells from whatever career_roi holds at migrate
  // time (empty here) — drop them so tests exercise the live-count path,
  // except the summary test below which seeds its own cells.
  await db.delete(roiStats);
});

describe("GET /api/roi", () => {
  test("demand sort is stable across pages (25 rows, 20 per page)", async () => {
    for (let i = 1; i <= 25; i++) {
      await seedRoi(`11-10${String(i).padStart(2, "0")}.00`, "6", {
        demand_score: 26 - i,
      });
    }
    const app = testApp(db);
    const page1 = await body(
      await app.request("/api/roi?area_code=6&sort=demand", {}, testEnv),
    );
    const page2 = await body(
      await app.request("/api/roi?area_code=6&sort=demand&page=2", {}, testEnv),
    );
    expect(page1.records).toHaveLength(20);
    expect(page2.records).toHaveLength(5);
    expect(page1.pagy).toEqual({ page: 1, items: 20, count: 25, pages: 2 });
    const scores = page1.records.map(
      (r: { demand_score: string }) => r.demand_score,
    );
    expect(scores).toEqual([...scores].sort((a, b) => Number(b) - Number(a)));
    const allIds = new Set([
      ...page1.records.map((r: { id: number }) => r.id),
      ...page2.records.map((r: { id: number }) => r.id),
    ]);
    expect(allIds.size).toBe(25);
  });

  test("ties break deterministically by rank, growth, then code", async () => {
    await seedRoi("11-1111.00", "6", {
      demand_score: 0.5,
      demand_rank: 2,
      projected_growth_percent: 1,
    });
    await seedRoi("11-2222.00", "6", {
      demand_score: 0.5,
      demand_rank: 1,
      projected_growth_percent: 1,
    });
    await seedRoi("11-3333.00", "6", {
      demand_score: 0.5,
      demand_rank: 1,
      projected_growth_percent: 9,
    });
    await seedRoi("11-0000.00", "6", {
      demand_score: 0.5,
      demand_rank: 1,
      projected_growth_percent: 9,
    });
    const res = await body(
      await testApp(db).request("/api/roi?area_code=6&sort=demand", {}, testEnv),
    );
    expect(
      res.records.map((r: { occupation_code: string }) => r.occupation_code),
    ).toEqual(["11-0000.00", "11-3333.00", "11-2222.00", "11-1111.00"]);
  });

  test("demand sort excludes rows without demand scores", async () => {
    await seedRoi("15-1252.00", "36", { demand_score: 0.3 });
    await seedRoi("29-1141.00", "36", { demand_score: null, roi_percentage: 99 });
    const res = await body(
      await testApp(db).request("/api/roi?area_code=36&sort=demand", {}, testEnv),
    );
    // Rails orders the demand-filtered relation: the NULL-demand row is
    // excluded even though its roi is higher (no roi fallback either,
    // since demand data exists for the area).
    expect(
      res.records.map((r: { occupation_code: string }) => r.occupation_code),
    ).toEqual(["15-1252.00"]);
    expect(res.pagy.count).toBe(1);
  });

  test("falls back to roi sort when no demand scores exist", async () => {
    await seedRoi("15-1252.00", "48", {
      roi_percentage: 5,
      demand_score: null,
    });
    await seedRoi("29-1141.00", "48", {
      roi_percentage: 20,
      demand_score: null,
    });
    const res = await body(
      await testApp(db).request("/api/roi?area_code=48", {}, testEnv),
    );
    expect(
      res.records.map((r: { roi_percentage: string }) => r.roi_percentage),
    ).toEqual(["20.0", "5.0"]);
  });

  test("demand ordering excludes swiped and demand-less careers", async () => {
    const swipedId = await seedRoi("15-1252.00", "48", {
      demand_score: 0.9,
      roi_percentage: 5,
    });
    await seedRoi("29-1141.00", "48", {
      demand_score: 0.5,
      roi_percentage: 50,
    });
    await seedRoi("11-1111.00", "48", {
      demand_score: null,
      roi_percentage: 10,
    });
    await db.insert(swipes).values({
      career_id: swipedId,
      user_id: "u1",
      direction: "right",
      feedback: null,
      created_at: stamp,
      updated_at: stamp,
    });
    // Rails orders the demand-filtered relation (before the swipe
    // exclusion): the swiped row drops out, the NULL-demand row was never
    // in, and only the remaining demand row is returned.
    const res = await body(
      await testApp(db).request("/api/roi?area_code=48&user_id=u1", {}, testEnv),
    );
    expect(
      res.records.map((r: { occupation_code: string }) => r.occupation_code),
    ).toEqual(["29-1141.00"]);
  });

  test("uses precomputed totals when summary cells exist", async () => {
    await seedRoi("15-1252.00", "99", { demand_score: 0.3 });
    await seedRoi("29-1141.00", "99", { demand_score: 0.4 });
    await db.insert(roiStats).values([
      { key: "total", n: 100 },
      { key: "demand_total", n: 42 },
      { key: "area:99", n: 43 },
    ]);
    const res = await body(
      await testApp(db).request("/api/roi?sort=demand", {}, testEnv),
    );
    // Records come from the 2 live rows; the total comes from the cell.
    expect(res.records).toHaveLength(2);
    expect(res.pagy.count).toBe(42);
  });

  test("personalized total subtracts only in-scope distinct swipes", async () => {
    await seedRoi("15-1252.00", "99", { demand_score: 0.3 });
    const swipedId = await seedRoi("29-1141.00", "99", { demand_score: 0.4 });
    await seedRoi("11-1111.00", "99", { demand_score: null });
    const metroId = await seedRoi("27-2021.00", "0644000", {
      demand_score: 0.9,
    });
    await db.insert(roiStats).values([
      { key: "total", n: 100 },
      { key: "demand_total", n: 42 },
    ]);
    const swipe = (career_id: number) => ({
      career_id,
      user_id: "u1",
      direction: "right",
      feedback: null,
      created_at: stamp,
      updated_at: stamp,
    });
    // Same career swiped twice counts once; the metro swipe is out of the
    // feed scope and must not reduce the cell total either.
    await db.insert(swipes).values([
      swipe(swipedId),
      swipe(swipedId),
      swipe(metroId),
    ]);
    const res = await body(
      await testApp(db).request("/api/roi?sort=demand&user_id=u1", {}, testEnv),
    );
    expect(res.records.map((r: { occupation_code: string }) => r.occupation_code)).toEqual([
      "15-1252.00",
    ]);
    expect(res.pagy.count).toBe(41);
  });

  test("user_id feeds are edge-cached per URL with a short TTL", async () => {
    await seedRoi("15-1252.00", "99", { demand_score: 0.3 });
    const calls = { match: 0, put: 0 };
    const store = new Map<string, Response>();
    const prev = (globalThis as Record<string, unknown>).caches;
    (globalThis as Record<string, unknown>).caches = {
      default: {
        match: async (key: string) => {
          calls.match += 1;
          // Like the real Cache API, every match yields a usable copy.
          const hit = store.get(String(key));
          return hit ? hit.clone() : undefined;
        },
        put: async (key: string, res: Response) => {
          calls.put += 1;
          store.set(String(key), res);
        },
        delete: async (key: string) => {
          store.delete(String(key));
        },
      },
    };
    try {
      const app = testApp(db);
      const url = "/api/roi?sort=demand&user_id=cache-u1";
      const miss = await app.request(url, {}, testEnv);
      const first = await body(miss);
      // MISS builds fresh: client copy stays private.
      expect(miss.headers.get("Cache-Control")).toBe("private, max-age=60");
      const second = await body(await app.request(url, {}, testEnv));
      expect(second).toEqual(first);
      expect(calls).toEqual({ match: 2, put: 1 });
      // HIT serves the stored copy, whose header was rewritten public for
      // Cache API eligibility — same URL, same user, so still correct.
      const cached = await app.request(url);
      expect(cached.headers.get("Cache-Control")).toBe("public, max-age=60");
    } finally {
      if (prev === undefined) delete (globalThis as Record<string, unknown>).caches;
      else (globalThis as Record<string, unknown>).caches = prev;
    }
  });

  test("a swipe write purges that user's cached feeds", async () => {
    const id = await seedRoi("15-1252.00", "99", { demand_score: 0.3 });
    const store = new Map<string, Response>();
    const prev = (globalThis as Record<string, unknown>).caches;
    (globalThis as Record<string, unknown>).caches = {
      default: {
        match: async (key: string) => {
          const hit = store.get(String(key));
          return hit ? hit.clone() : undefined;
        },
        put: async (key: string, res: Response) => {
          store.set(String(key), res);
        },
        delete: async (key: string) => {
          return store.delete(String(key));
        },
      },
    };
    // Execution context that collects waitUntil work so the test can flush
    // it deterministically — the POST's purge runs through this path, not a
    // direct helper call.
    const pending: Promise<unknown>[] = [];
    const ctx = {
      waitUntil: (p: Promise<unknown>) => {
        pending.push(p);
      },
      passThroughOnException: () => {},
    };
    const flush = async () => {
      await Promise.all(pending.splice(0));
    };
    try {
      const app = testApp(db);
      const url = "/api/roi?sort=demand&user_id=purge-u1";
      await body(await app.request(url, {}, testEnv, ctx as never));
      await flush();
      expect(store.size).toBe(1);
      const posted = await app.request(
        "/api/swipes",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ career_id: id, user_id: "purge-u1", direction: "right" }),
        },
        testEnv,
        ctx as never,
      );
      expect(posted.status).toBe(201);
      await flush();
      expect(store.size).toBe(0);
    } finally {
      if (prev === undefined) delete (globalThis as Record<string, unknown>).caches;
      else (globalThis as Record<string, unknown>).caches = prev;
    }
  });

  test("each salary alias applies independently, strictest wins", async () => {
    // Distinct roi values keep the roi-fallback order deterministic.
    await seedRoi("15-1252.00", "99", {
      annual_median_salary: 40000,
      roi_percentage: 30,
    });
    await seedRoi("29-1141.00", "99", {
      annual_median_salary: 90000,
      roi_percentage: 20,
    });
    await seedRoi("11-1111.00", "99", {
      annual_median_salary: 120000,
      roi_percentage: 10,
    });
    const app = testApp(db);
    const codes = async (qs: string) =>
      (
        await body(await app.request(`/api/roi?${qs}`, {}, testEnv))
      ).records.map((r: { occupation_code: string }) => r.occupation_code);
    // Each alias alone.
    expect(await codes("salary_min=50000")).toEqual(["29-1141.00", "11-1111.00"]);
    expect(await codes("min_salary=100000")).toEqual(["11-1111.00"]);
    expect(await codes("salary_max=50000")).toEqual(["15-1252.00"]);
    expect(await codes("max_salary=100000")).toEqual(["15-1252.00", "29-1141.00"]);
    // Both minimum aliases present: strictest wins.
    expect(await codes("salary_min=50000&min_salary=100000")).toEqual([
      "11-1111.00",
    ]);
    // Both maximum aliases present: strictest wins.
    expect(await codes("salary_max=100000&max_salary=50000")).toEqual([
      "15-1252.00",
    ]);
  });

  test("preference filters: desk_only, people_facing, soc_groups, ceilings", async () => {
    // Distinct roi values keep the roi order deterministic.
    await seedRoi("15-1252.00", "99", {
      roi_percentage: 30,
      desk_based: 1,
      people_facing: 0,
      job_zone: 4,
      years_to_breakeven: 2,
    });
    await seedRoi("29-1141.00", "99", {
      roi_percentage: 20,
      desk_based: 0,
      people_facing: 1,
      job_zone: 5,
      years_to_breakeven: 8,
    });
    await seedRoi("43-9061.00", "99", {
      roi_percentage: 10,
      desk_based: 1,
      people_facing: 1,
      job_zone: 2,
      years_to_breakeven: 1,
    });
    await seedRoi("47-2061.00", "99", {
      roi_percentage: 5,
      desk_based: null,
      people_facing: null,
      job_zone: 2,
      years_to_breakeven: null,
    });
    const app = testApp(db);
    const codes = async (qs: string) => {
      const res = await body(await app.request(`/api/roi?sort=roi&${qs}`, {}, testEnv));
      return res.records.map((r: { occupation_code: string }) => r.occupation_code);
    };
    expect(await codes("desk_only=1")).toEqual(["15-1252.00", "43-9061.00"]);
    // Active contrast: known non-desk only (unknown-flag row excluded).
    expect(await codes("desk_only=active")).toEqual(["29-1141.00"]);
    expect(await codes("people_facing=people")).toEqual(["29-1141.00", "43-9061.00"]);
    expect(await codes("people_facing=solo")).toEqual(["15-1252.00"]);
    expect(await codes("soc_groups=15,43")).toEqual(["15-1252.00", "43-9061.00"]);
    // Invalid group codes are ignored, leaving the feed unfiltered.
    expect(await codes("soc_groups=xx,1")).toEqual([
      "15-1252.00",
      "29-1141.00",
      "43-9061.00",
      "47-2061.00",
    ]);
    // Ceilings exclude NULLs (unknown breakeven must not pass a ceiling).
    expect(await codes("max_breakeven=2")).toEqual(["15-1252.00", "43-9061.00"]);
    expect(await codes("max_job_zone=2")).toEqual(["43-9061.00", "47-2061.00"]);
    // Invalid ceiling ignored; combined filters intersect.
    expect(await codes("max_breakeven=abc")).toHaveLength(4);
    expect(await codes("desk_only=1&people_facing=people")).toEqual(["43-9061.00"]);
    // Flags serialize as boolean | null (unknown stays null, never false).
    const res = await body(await app.request("/api/roi?sort=roi", {}, testEnv));
    const byCode = Object.fromEntries(
      res.records.map((r: { occupation_code: string }) => [r.occupation_code, r]),
    );
    expect(byCode["15-1252.00"].desk_based).toBe(true);
    expect(byCode["15-1252.00"].people_facing).toBe(false);
    expect(byCode["47-2061.00"].desk_based).toBeNull();
    expect(byCode["47-2061.00"].people_facing).toBeNull();
  });

  test("non-numeric salary bounds behave like Rails to_f (0)", async () => {
    await seedRoi("15-1252.00", "99", { annual_median_salary: 40000 });
    await seedRoi("29-1141.00", "99", { annual_median_salary: -5000 });
    await seedRoi("11-1111.00", "99", { annual_median_salary: null });
    // to_f turns "abc" into 0.0: the positive row stays, the negative and
    // NULL rows drop. Ignoring the bound entirely would keep all three.
    const res = await body(
      await testApp(db).request("/api/roi?min_salary=abc", {}, testEnv),
    );
    expect(
      res.records.map((r: { occupation_code: string }) => r.occupation_code),
    ).toEqual(["15-1252.00"]);
  });

  test("user_id excludes swiped careers and area echo works", async () => {
    const id = await seedRoi("15-1252.00", "6", { area_name: "California" });
    await seedRoi("29-1141.00", "6", { area_name: "California" });
    await db.insert(swipes).values({
      career_id: id,
      user_id: "u1",
      direction: "left",
      feedback: null,
      created_at: stamp,
      updated_at: stamp,
    });
    const res = await body(
      await testApp(db).request("/api/roi?area_code=6&user_id=u1", {}, testEnv),
    );
    expect(res.records).toHaveLength(1);
    expect(res.records[0].occupation_code).toBe("29-1141.00");
    expect(res.area_code).toBe("6");
    expect(res.area_name).toBe("California");
  });

  test("merges career_contents and parses skills JSON", async () => {
    await seedRoi("15-1252.00", "99", {
      annual_median_salary: 80000,
      roi_percentage: 12.5,
    });
    await db.insert(careerContents).values({
      occupation_code: "15-1252.00",
      day_in_life_summary: "summary",
      day_in_life_full: "full",
      video_url: "https://example.test/v.mp4",
      created_at: stamp,
      updated_at: stamp,
    });
    const res = await body(
      await testApp(db).request("/api/roi?area_code=99", {}, testEnv),
    );
    expect(res.records[0].day_in_life_summary).toBe("summary");
    expect(res.records[0].video_url).toBe("https://example.test/v.mp4");
    expect(res.records[0].skills).toEqual(["skill-a"]);
  });

  test("decimals serialize as Rails-style numeric strings", async () => {
    await seedRoi("15-1252.00", "99", {
      annual_median_salary: 80000,
      roi_percentage: 12.5,
      demand_score: null,
    });
    const res = await body(
      await testApp(db).request("/api/roi?area_code=99", {}, testEnv),
    );
    const row = res.records[0];
    expect(row.annual_median_salary).toBe("80000.0");
    expect(row.roi_percentage).toBe("12.5");
    expect(row.demand_score).toBeNull();
    expect(row.years_to_breakeven).toBe(2);
  });

  test("rows without content omit the day-in-the-life keys", async () => {
    await seedRoi("15-1252.00", "99");
    const res = await body(
      await testApp(db).request("/api/roi?area_code=99", {}, testEnv),
    );
    expect(res.records[0]).not.toHaveProperty("day_in_life_summary");
    expect(res.records[0]).not.toHaveProperty("day_in_life_full");
    expect(res.records[0]).not.toHaveProperty("video_url");
  });
});

describe("GET /api/roi/:id", () => {
  test("finds by code with default area 99; 400/404 otherwise", async () => {
    await seedRoi("15-1252.00", "99");
    const ok = await testApp(db).request("/api/roi/15-1252", {}, testEnv);
    expect(ok.status).toBe(200);
    expect((await body(ok)).occupation_code).toBe("15-1252.00");
    const bad = await testApp(db).request("/api/roi/nope", {}, testEnv);
    expect(bad.status).toBe(400);
    const missing = await testApp(db).request(
      "/api/roi/15-1252?area=06",
      {},
      testEnv,
    );
    expect(missing.status).toBe(404);
  });
});

describe("GET /api/roi/search", () => {
  test("requires q and matches by name exactly", async () => {
    await seedRoi("15-1252.00", "99", {
      occupation_name: "Software Developers",
    });
    await seedRoi("29-1141.00", "99", {
      occupation_name: "Registered Nurses",
    });
    const missing = await testApp(db).request("/api/roi/search", {}, testEnv);
    expect(missing.status).toBe(400);
    const blank = await testApp(db).request(
      "/api/roi/search?q=%20%20",
      {},
      testEnv,
    );
    expect(blank.status).toBe(400);
    const res = await body(
      await testApp(db).request("/api/roi/search?q=software", {}, testEnv),
    );
    expect(res.records).toHaveLength(1);
    expect(res.records[0].occupation_code).toBe("15-1252.00");
  });
});

describe("GET /api/roi/by_*", () => {
  test("each orders as named", async () => {
    await seedRoi("15-1252.00", "99", {
      annual_median_salary: 40000,
      roi_percentage: 30,
      years_to_breakeven: 5,
    });
    await seedRoi("29-1141.00", "99", {
      annual_median_salary: 90000,
      roi_percentage: 5,
      years_to_breakeven: 1,
    });
    const app = testApp(db);
    const salary = await body(
      await app.request("/api/roi/by_salary", {}, testEnv),
    );
    expect(salary.records[0].occupation_code).toBe("29-1141.00");
    const roi = await body(await app.request("/api/roi/by_roi", {}, testEnv));
    expect(roi.records[0].occupation_code).toBe("15-1252.00");
    const be = await body(
      await app.request("/api/roi/by_breakeven", {}, testEnv),
    );
    expect(be.records[0].occupation_code).toBe("29-1141.00");
  });
});

describe("GET /api/roi/map_summary", () => {
  test("aggregates state areas, skipping 99 and metro codes", async () => {
    await seedRoi("15-1252.00", "06", {
      annual_median_salary: 100000,
      roi_percentage: 20,
      demand_score: 0.5,
      demand_rank: 3,
    });
    await seedRoi("29-1141.00", "06", {
      annual_median_salary: 80000,
      roi_percentage: 10,
      demand_score: null,
      demand_rank: null,
    });
    await seedRoi("15-1252.00", "99", { annual_median_salary: 1 });
    await seedRoi("15-1252.00", "06440", { annual_median_salary: 1 });
    const res = await body(
      await testApp(db).request("/api/roi/map_summary", {}, testEnv),
    );
    expect(Object.keys(res.states)).toEqual(["06"]);
    expect(res.states["06"]).toEqual({
      hasRecords: true,
      avgSalary: 90000,
      adjustedSalary: 50000,
      medianRoi: 15,
      highRoiCount: 1,
      demandCount: 1,
      demandAvgRank: 3,
    });
  });

  test("serves precomputed rows when the map table is seeded", async () => {
    await seedRoi("15-1252.00", "06", {
      annual_median_salary: 100000,
      roi_percentage: 20,
      demand_score: 0.5,
      demand_rank: 3,
    });
    await db.insert(roiMapSummary).values({
      area_code: "06",
      n: 2,
      avgSalary: 90000,
      avgAdjusted: 50000,
      medianRoi: 15,
      highRoiCount: 1,
      demandCount: 1,
      demandAvgRank: 3,
    });
    const res = await body(
      await testApp(db).request("/api/roi/map_summary", {}, testEnv),
    );
    // Served from the table, not recomputed (live data would give n=1).
    expect(res.states).toEqual({
      "06": {
        hasRecords: true,
        avgSalary: 90000,
        adjustedSalary: 50000,
        medianRoi: 15,
        highRoiCount: 1,
        demandCount: 1,
        demandAvgRank: 3,
      },
    });
  });
});
