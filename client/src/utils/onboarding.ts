import { DeskPref, PeopleFacingPref, SortOption } from '../types';

export const NATIONAL_STATE_CODE = '99';
export const DEFAULT_EDU_PREF: EduPref = 'any';

export const ONBOARDING_STORAGE_KEYS = {
  onboarded: 'careerality_onboarded',
  eduPref: 'careerality_edu_pref',
} as const;

export type EduPref = 'none' | 'associate' | 'bachelor' | 'graduate' | 'any';

export type SalaryPresetKey = 'any' | '30k' | '50k' | '75k' | '100k' | '150k';

export interface SalaryPreset {
  key: SalaryPresetKey;
  label: string;
  minSalary: number;
}

export const SALARY_PRESETS: SalaryPreset[] = [
  { key: 'any', label: 'Any', minSalary: 0 },
  { key: '30k', label: '$30k+', minSalary: 30000 },
  { key: '50k', label: '$50k+', minSalary: 50000 },
  { key: '75k', label: '$75k+', minSalary: 75000 },
  { key: '100k', label: '$100k+', minSalary: 100000 },
  { key: '150k', label: '$150k+', minSalary: 150000 },
];

export interface EduPrefOption {
  value: EduPref;
  label: string;
}

export const EDU_PREF_OPTIONS: EduPrefOption[] = [
  { value: 'none', label: 'No degree required' },
  { value: 'associate', label: "Associate's" },
  { value: 'bachelor', label: "Bachelor's" },
  { value: 'graduate', label: 'Graduate' },
  { value: 'any', label: 'Any' },
];

export interface PriorityOption {
  value: SortOption;
  label: string;
}

export const PRIORITY_OPTIONS: PriorityOption[] = [
  { value: 'salary', label: 'Maximize pay' },
  { value: 'breakeven', label: 'Fastest break-even' },
  { value: 'demand', label: 'Most demand' },
  { value: 'roi', label: 'Best ROI' },
];

// Education preference -> O*NET Job Zone cap actually applied to the feed.
// Zones: 1 little/no prep, 2 some prep, 3 medium (associate), 4 considerable
// (bachelor's), 5 extensive (graduate). 'any' and 'graduate' are uncapped:
// a cap of 5 would exclude nothing known (5 is the scale max) but would
// still drop NULL-zone rows, whose prep level is merely unrecorded. The
// preference itself is still stored distinctly (see OnboardingPayload.eduPref).
export const EDU_MAX_JOB_ZONE: Record<EduPref, number | null> = {
  none: 2,
  associate: 3,
  bachelor: 4,
  graduate: null,
  any: null,
};

export interface EducationCapOption {
  maxJobZone: number | null;
  label: string;
}

export const EDUCATION_CAP_OPTIONS: EducationCapOption[] = [
  { maxJobZone: null, label: 'Any amount' },
  { maxJobZone: 2, label: 'No degree / short training' },
  { maxJobZone: 3, label: "Up to associate's" },
  { maxJobZone: 4, label: "Up to bachelor's" },
];

export interface BreakevenOption {
  key: string;
  label: string;
  value: number | null;
}

export const BREAKEVEN_OPTIONS: BreakevenOption[] = [
  { key: 'any', label: 'Any payback time', value: null },
  { key: '2', label: 'Pays back in ≤2 yrs', value: 2 },
  { key: '5', label: 'Pays back in ≤5 yrs', value: 5 },
  { key: '10', label: 'Pays back in ≤10 yrs', value: 10 },
];

// SOC major groups (first two digits of occupation_code), friendly labels.
// Filtering on these needs no extra data column — the code already carries it.
export interface FieldOption {
  code: string;
  label: string;
}

export const FIELD_OPTIONS: FieldOption[] = [
  { code: '11', label: 'Management' },
  { code: '13', label: 'Business & finance' },
  { code: '15', label: 'Computers & math' },
  { code: '17', label: 'Engineering' },
  { code: '19', label: 'Science' },
  { code: '21', label: 'Community & social service' },
  { code: '23', label: 'Legal' },
  { code: '25', label: 'Education' },
  { code: '27', label: 'Arts & media' },
  { code: '29', label: 'Healthcare (practitioner)' },
  { code: '31', label: 'Healthcare support' },
  { code: '33', label: 'Protective service' },
  { code: '35', label: 'Food service' },
  { code: '37', label: 'Building & grounds' },
  { code: '39', label: 'Personal care' },
  { code: '41', label: 'Sales' },
  { code: '43', label: 'Office & admin' },
  { code: '45', label: 'Farming & outdoors' },
  { code: '47', label: 'Construction' },
  { code: '49', label: 'Installation & repair' },
  { code: '51', label: 'Production / manufacturing' },
  { code: '53', label: 'Transportation' },
];

// Zero-based quiz steps.
export const ONBOARDING_STEPS = {
  welcome: 0,
  location: 1,
  salary: 2,
  education: 3,
  workStyle: 4,
  field: 5,
  priority: 6,
} as const;

export const TOTAL_STEPS = 7;

export interface StateOption {
  area_code: string;
  area_name: string;
}

export interface OnboardingAnswers {
  stateCode: string | null;
  salaryPreset: SalaryPresetKey | null;
  eduPref: EduPref | null;
  priority: SortOption | null;
  // Work-style + field steps default to unrestricted ("any") so they never
  // block progress; only education/location/salary/priority require a pick.
  deskPref: DeskPref;
  peopleFacing: PeopleFacingPref;
  fieldGroups: string[];
  maxBreakeven: number | null;
}

export const EMPTY_ANSWERS: OnboardingAnswers = {
  stateCode: null,
  salaryPreset: null,
  eduPref: null,
  priority: null,
  deskPref: 'any',
  peopleFacing: 'any',
  fieldGroups: [],
  maxBreakeven: null,
};

export const canAdvance = (step: number, answers: OnboardingAnswers): boolean => {
  switch (step) {
    case ONBOARDING_STEPS.location:
      return answers.stateCode !== null;
    case ONBOARDING_STEPS.salary:
      return answers.salaryPreset !== null;
    case ONBOARDING_STEPS.education:
      return answers.eduPref !== null;
    case ONBOARDING_STEPS.priority:
      return answers.priority !== null;
    default:
      return true;
  }
};

export interface OnboardingPayload {
  filterPatch: {
    stateCode: string;
    minSalary: number;
    deskPref: DeskPref;
    peopleFacing: PeopleFacingPref;
    socGroups: string[];
    maxBreakeven: number | null;
    maxJobZone: number | null;
  };
  sortBy: SortOption;
  eduPref: EduPref;
}

export const assemblePayload = (answers: OnboardingAnswers): OnboardingPayload => {
  const preset =
    SALARY_PRESETS.find(p => p.key === answers.salaryPreset) ?? SALARY_PRESETS[0];
  const eduPref = answers.eduPref ?? DEFAULT_EDU_PREF;
  return {
    filterPatch: {
      stateCode: answers.stateCode ?? NATIONAL_STATE_CODE,
      minSalary: preset.minSalary,
      deskPref: answers.deskPref,
      peopleFacing: answers.peopleFacing,
      socGroups: [...answers.fieldGroups],
      maxBreakeven: answers.maxBreakeven,
      maxJobZone: EDU_MAX_JOB_ZONE[eduPref],
    },
    sortBy: answers.priority ?? 'roi',
    eduPref,
  };
};

// Pins the national option (area_code "99") first with a friendlier label,
// mirroring FilterSheet's ordering of the /api/areas/states response.
export const buildStateOptions = (states: StateOption[]): StateOption[] => {
  const national = states.find(s => s.area_code === NATIONAL_STATE_CODE);
  if (!national) return states;
  return [
    { ...national, area_name: 'National (all states)' },
    ...states.filter(s => s.area_code !== NATIONAL_STATE_CODE),
  ];
};

export const filterStateOptions = (states: StateOption[], query: string): StateOption[] => {
  const q = query.trim().toLowerCase();
  if (!q) return states;
  return states.filter(s => s.area_name.toLowerCase().includes(q));
};
