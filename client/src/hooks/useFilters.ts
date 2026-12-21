import { useCallback } from 'react';
import { useLocalStorage } from './useLocalStorage';
import { PeopleFacingPref, SortOption } from '../types';

export interface Filters {
  stateCode: string;
  salaryMin: number;
  salaryMax: number;
  sortBy: SortOption;
  deskOnly: boolean;
  peopleFacing: PeopleFacingPref;
  socGroups: string[];
  maxBreakeven: number | null;
  maxJobZone: number | null;
}

const DEFAULT_FILTERS: Filters = {
  stateCode: '99',
  salaryMin: 0,
  salaryMax: 1000000,
  sortBy: 'roi',
  deskOnly: false,
  peopleFacing: 'any',
  socGroups: [],
  maxBreakeven: null,
  maxJobZone: null,
};

interface UseFiltersResult {
  filters: Filters;
  setStateCode: (stateCode: string) => void;
  setSalaryMin: (salary: number) => void;
  setSalaryMax: (salary: number) => void;
  setSortBy: (sortBy: SortOption) => void;
  applyFilters: (patch: Partial<Filters>) => void;
  resetFilters: () => void;
}

export const useFilters = (): UseFiltersResult => {
  const [filters, setFilters] = useLocalStorage<Filters>('careerality_filters', DEFAULT_FILTERS);

  const setStateCode = useCallback(
    (stateCode: string) => {
      setFilters(prev => ({ ...prev, stateCode }));
    },
    [setFilters],
  );

  const setSalaryMin = useCallback(
    (salary: number) => {
      setFilters(prev => ({ ...prev, salaryMin: salary }));
    },
    [setFilters],
  );

  const setSalaryMax = useCallback(
    (salary: number) => {
      setFilters(prev => ({ ...prev, salaryMax: salary }));
    },
    [setFilters],
  );

  const setSortBy = useCallback(
    (sortBy: SortOption) => {
      setFilters(prev => ({ ...prev, sortBy }));
    },
    [setFilters],
  );

  const applyFilters = useCallback(
    (patch: Partial<Filters>) => {
      setFilters(prev => ({ ...prev, ...patch }));
    },
    [setFilters],
  );

  const resetFilters = useCallback(() => {
    setFilters(DEFAULT_FILTERS);
  }, [setFilters]);

  return {
    // Merge defaults so values stored before new filter fields existed still work.
    filters: { ...DEFAULT_FILTERS, ...filters },
    setStateCode,
    setSalaryMin,
    setSalaryMax,
    setSortBy,
    applyFilters,
    resetFilters,
  };
};
