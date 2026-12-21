export interface CareerROI {
  id: number;
  occupation_code: string;
  occupation_name: string;
  area_code: string;
  area_name: string;
  annual_median_salary: string;
  education_cost: string;
  years_to_breakeven: number | null;
  roi_percentage: string;
  job_zone: number;
  education_level: string;
  skills: string[];
  cost_of_living_index: string;
  adjusted_salary: string;
  industry_code: string;
  industry_name: string;
  demand_rank: number | null;
  demand_score: number | null;
  avg_annual_openings: number | null;
  projected_growth_percent: number | null;
  day_in_life_summary?: string;
  day_in_life_full?: string;
  video_url?: string;
  // O*NET Work Context flags (see data/work_context_flags.py): true/false,
  // null when unknown (no O*NET match, e.g. BLS aggregate rows). Optional
  // because older catalog bundles / server payloads predate the columns.
  desk_based?: boolean | null;
  people_facing?: boolean | null;
}

export interface RoiResponse {
  records: CareerROI[];
  pagy: { page: number; items: number; count: number; pages: number };
  area_code?: string;
  area_name?: string;
}

export interface LikedResponse {
  records: Array<CareerROI & { swipe_id: number; swiped_at: string }>;
}

export interface CareerImage {
  id: number;
  occupation_code: string;
  image_url: string;
  prompt_used: string;
  position: number;
}

export interface CareerContent {
  occupation_code: string;
  day_in_life_summary: string | null;
  day_in_life_full: string | null;
  video_url: string | null;
}

export interface DataSource {
  name: string;
  source: string;
  lag: string;
  description: string;
  lastUpdated: string;
}

export interface InfoRowProps {
  label: string;
  value: string | number;
  valueColor?: string;
  highlight?: boolean;
}

export interface SectionProps {
  title: string;
  children: React.ReactNode;
}

export type SwipeDirection = 'left' | 'right';

export interface Swipe {
  id: string;
  careerId: number;
  direction: SwipeDirection;
  feedback?: string;
  createdAt: Date;
}

export type SortOption = 'roi' | 'salary' | 'breakeven' | 'demand';

// 'people' = contact-with-others-heavy jobs, 'solo' = the rest (known only).
export type PeopleFacingPref = 'any' | 'people' | 'solo';

// Mirror contrast on the physical axis: 'desk' = sitting-dominant indoors
// jobs, 'active' = known non-desk (standing/walking/hands-on/outdoor) jobs.
export type DeskPref = 'any' | 'desk' | 'active';

export interface FilterState {
  stateCode: string;
  minSalary: number;
  maxSalary: number;
  sortBy: SortOption;
  // Preference filters (onboarding + FilterSheet). Defaults are inert:
  // deskPref/peopleFacing 'any', no SOC groups, no ceilings.
  deskPref: DeskPref;
  peopleFacing: PeopleFacingPref;
  socGroups: string[];
  maxBreakeven: number | null;
  maxJobZone: number | null;
}

export type SwipeHistory = Swipe[];

/* eslint-disable @typescript-eslint/no-namespace */
declare global {
  namespace ReactNavigation {
    interface RootParamList {
      Search: undefined;
    }
  }
}
/* eslint-enable @typescript-eslint/no-namespace */

// Raw swipe row as returned by GET /api/swipes
export interface SwipeApiRecord {
  id: number;
  career_id: number;
  direction: 'left' | 'right';
  feedback?: string | null;
  created_at: string;
}
