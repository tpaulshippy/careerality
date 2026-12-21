import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  Modal, 
  TouchableOpacity, 
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  ViewStyle,
  TextStyle,
  TouchableWithoutFeedback,
} from 'react-native';
import { Picker } from '@react-native-picker/picker';
import MultiSlider from '@ptomasroos/react-native-multi-slider';
import { useTheme } from '../hooks/useTheme';
import { listStatesOrFallback } from '../data/catalog';
import { FilterChip } from './FilterChip';
import { DeskPref, FilterState, PeopleFacingPref, SortOption } from '../types';
import { BREAKEVEN_OPTIONS, EDUCATION_CAP_OPTIONS, FIELD_OPTIONS } from '../utils/onboarding';

export type { FilterState };

interface FilterSheetProps {
  visible: boolean;
  onClose: () => void;
  onApply: (filters: FilterState) => void;
  initialFilters?: FilterState;
}

const defaultFilters: FilterState = {
  stateCode: '99',
  minSalary: 0,
  maxSalary: 1000000,
  sortBy: 'roi',
  deskPref: 'any',
  peopleFacing: 'any',
  socGroups: [],
  maxBreakeven: null,
  maxJobZone: null,
};

const DESK_OPTIONS: { key: DeskPref; label: string }[] = [
  { key: 'any', label: 'Any — desk or active' },
  { key: 'desk', label: 'Desk job only (mostly sitting, indoors)' },
  { key: 'active', label: 'Active / hands-on (not a desk job)' },
];

const PEOPLE_OPTIONS: { key: PeopleFacingPref; label: string }[] = [
  { key: 'any', label: 'Any — people or solo' },
  { key: 'people', label: 'With people all day' },
  { key: 'solo', label: 'Mostly solo' },
];

const SORT_OPTIONS: { key: SortOption; label: string }[] = [
  { key: 'roi', label: 'Best ROI' },
  { key: 'salary', label: 'Highest Salary' },
  { key: 'breakeven', label: 'Fastest Break-even' },
  { key: 'demand', label: 'Most In-Demand' },
];

export const FilterSheet: React.FC<FilterSheetProps> = ({
  visible,
  onClose,
  onApply,
  initialFilters,
}) => {
  const theme = useTheme();
  const [filters, setFilters] = useState<FilterState>(initialFilters || defaultFilters);
  // Re-seed from initialFilters on the closed->open edge: the sheet stays
  // mounted while closed, so filters applied/cleared elsewhere (e.g.
  // Discover's "Clear those preferences") would otherwise leave stale
  // selections here to silently re-apply. Edge-triggered on `visible`
  // (not an effect on initialFilters, whose identity changes on every
  // Discover render) so in-progress edits while open are never clobbered.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setFilters(initialFilters || defaultFilters);
  }
  const [states, setStates] = useState<{ area_code: string; area_name: string }[]>([]);
  const [statesLoading, setStatesLoading] = useState(false);
  const [statesError, setStatesError] = useState<string | null>(null);

  useEffect(() => {
    const fetchStates = async () => {
      setStatesLoading(true);
      setStatesError(null);
      try {
        // Local-first states: bundle when populated, server fallback otherwise.
        const data = await listStatesOrFallback();
        setStates(data.states || []);
      } catch (err) {
        setStatesError(err instanceof Error ? err.message : 'Unknown error');
      } finally {
        setStatesLoading(false);
      }
    };
    fetchStates();
  }, []);

  // Pin the national option (area_code "99") first instead of leaving "U.S."
  // sorted alphabetically between Texas and Utah.
  const national = states.find(s => s.area_code === '99');
  const orderedStates = national
    ? [{ ...national, area_name: 'National (all states)' }, ...states.filter(s => s.area_code !== '99')]
    : states;

  const handleApply = () => {
    onApply(filters);
    onClose();
  };

  const handleReset = () => {
    setFilters(defaultFilters);
    onApply(defaultFilters);
    onClose();
  };

  const updateStateCode = (stateCode: string) => {
    setFilters(prev => ({ ...prev, stateCode }));
  };

  const updateSortBy = (sortBy: SortOption) => {
    setFilters(prev => ({ ...prev, sortBy }));
  };

  const handleSalaryChange = (selectedMin: number, selectedMax: number) => {
    setFilters(prev => ({ ...prev, minSalary: selectedMin, maxSalary: selectedMax }));
  };

  const toggleSocGroup = (code: string) => {
    setFilters(prev => ({
      ...prev,
      socGroups: prev.socGroups.includes(code)
        ? prev.socGroups.filter(c => c !== code)
        : [...prev.socGroups, code],
    }));
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback>
            <View style={[
              styles.sheet,
              { backgroundColor: theme.colors.surface }
            ]}>
              <View style={styles.handle} />
              
              <View style={styles.header}>
                <Text style={[styles.title, { color: theme.colors.text.primary }]}>
                  Filters
                </Text>
                <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                  <Text style={[styles.closeButton, { color: theme.colors.text.muted }]}>
                    ×
                  </Text>
                </TouchableOpacity>
              </View>

              <ScrollView
                style={styles.content}
                contentContainerStyle={styles.contentInner}
                showsVerticalScrollIndicator
                bounces={false}
              >
                <View style={styles.section}>
                  <Text style={[styles.sectionTitle, { color: theme.colors.primary }]}>
                    Location
                  </Text>
                  {statesLoading ? (
                    <ActivityIndicator size="small" color={theme.colors.primary} />
                  ) : statesError ? (
                    <Text style={{ color: theme.colors.text.muted }}>{statesError}</Text>
                  ) : (
                    <Picker
                      selectedValue={filters.stateCode}
                      onValueChange={(value) => updateStateCode(value as string)}
                      style={{
                        backgroundColor: theme.colors.background,
                        color: theme.colors.text.primary,
                        borderColor: theme.colors.border,
                      }}
                      itemStyle={{ fontSize: 14, height: 100 }}
                    >
                      {orderedStates.map((state) => (
                        <Picker.Item
                          key={state.area_code}
                          label={state.area_name}
                          value={state.area_code}
                        />
                      ))}
                    </Picker>
                  )}
                </View>

                <View style={styles.section}>
                  <Text style={[styles.sectionTitle, { color: theme.colors.primary }]}>
                    Sort By
                  </Text>
                  {SORT_OPTIONS.map((option) => (
                    <TouchableOpacity
                      key={option.key}
                      style={[
                        styles.optionRow,
                        { borderColor: theme.colors.border },
                        filters.sortBy === option.key && {
                          backgroundColor: theme.colors.primaryLight,
                          borderColor: theme.colors.primary,
                        },
                      ]}
                      onPress={() => updateSortBy(option.key)}
                      activeOpacity={0.8}
                    >
                      <Text
                        style={[
                          styles.optionRowText,
                          { color: theme.colors.text.primary },
                          filters.sortBy === option.key && { color: theme.colors.primary },
                        ]}
                      >
                        {option.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <View style={styles.section}>
                  <Text style={[styles.sectionTitle, { color: theme.colors.primary }]}>
                    Salary Range
                  </Text>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                    <Text style={[styles.inputLabel, { color: theme.colors.text.secondary }]}>
                      ${filters.minSalary.toLocaleString()}
                    </Text>
                    <Text style={[styles.inputLabel, { color: theme.colors.text.secondary }]}>
                      ${filters.maxSalary.toLocaleString()}
                    </Text>
                  </View>
                  <MultiSlider
                    values={[filters.minSalary, filters.maxSalary]}
                    min={0}
                    max={1000000}
                    step={1000}
                    onValuesChange={(values) => handleSalaryChange(values[0], values[1])}
                    selectedStyle={{ backgroundColor: theme.colors.primary }}
                    containerStyle={{ height: 70, padding: 10 }}
                    trackStyle={{ backgroundColor: theme.colors.background }}
                    markerStyle={{ borderColor: theme.colors.border, borderWidth: 1 }}
                  />
                </View>

                <View style={styles.section}>
                  <Text style={[styles.sectionTitle, { color: theme.colors.primary }]}>
                    Work Style
                  </Text>
                  {DESK_OPTIONS.map((option) => (
                    <TouchableOpacity
                      key={option.key}
                      style={[
                        styles.optionRow,
                        { borderColor: theme.colors.border },
                        filters.deskPref === option.key && {
                          backgroundColor: theme.colors.primaryLight,
                          borderColor: theme.colors.primary,
                        },
                      ]}
                      onPress={() => setFilters(prev => ({ ...prev, deskPref: option.key }))}
                      activeOpacity={0.8}
                    >
                      <Text
                        style={[
                          styles.optionRowText,
                          { color: theme.colors.text.primary },
                          filters.deskPref === option.key && { color: theme.colors.primary },
                        ]}
                      >
                        {option.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                  {PEOPLE_OPTIONS.map((option) => (
                    <TouchableOpacity
                      key={option.key}
                      style={[
                        styles.optionRow,
                        { borderColor: theme.colors.border },
                        filters.peopleFacing === option.key && {
                          backgroundColor: theme.colors.primaryLight,
                          borderColor: theme.colors.primary,
                        },
                      ]}
                      onPress={() => setFilters(prev => ({ ...prev, peopleFacing: option.key }))}
                      activeOpacity={0.8}
                    >
                      <Text
                        style={[
                          styles.optionRowText,
                          { color: theme.colors.text.primary },
                          filters.peopleFacing === option.key && { color: theme.colors.primary },
                        ]}
                      >
                        {option.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <View style={styles.section}>
                  <Text style={[styles.sectionTitle, { color: theme.colors.primary }]}>
                    Fields of Interest
                  </Text>
                  <View style={styles.chipWrap}>
                    {FIELD_OPTIONS.map(option => (
                      <FilterChip
                        key={option.code}
                        label={option.label}
                        selected={filters.socGroups.includes(option.code)}
                        onPress={() => toggleSocGroup(option.code)}
                      />
                    ))}
                  </View>
                  <Text style={[styles.sectionHint, { color: theme.colors.text.secondary }]}>
                    None selected = every field.
                  </Text>
                </View>

                <View style={styles.section}>
                  <Text style={[styles.sectionTitle, { color: theme.colors.primary }]}>
                    Education Required
                  </Text>
                  {EDUCATION_CAP_OPTIONS.map((option) => (
                    <TouchableOpacity
                      key={option.label}
                      style={[
                        styles.optionRow,
                        { borderColor: theme.colors.border },
                        filters.maxJobZone === option.maxJobZone && {
                          backgroundColor: theme.colors.primaryLight,
                          borderColor: theme.colors.primary,
                        },
                      ]}
                      onPress={() => setFilters(prev => ({ ...prev, maxJobZone: option.maxJobZone }))}
                      activeOpacity={0.8}
                    >
                      <Text
                        style={[
                          styles.optionRowText,
                          { color: theme.colors.text.primary },
                          filters.maxJobZone === option.maxJobZone && { color: theme.colors.primary },
                        ]}
                      >
                        {option.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <View style={styles.section}>
                  <Text style={[styles.sectionTitle, { color: theme.colors.primary }]}>
                    Education Payback
                  </Text>
                  {BREAKEVEN_OPTIONS.map((option) => (
                    <TouchableOpacity
                      key={option.key}
                      style={[
                        styles.optionRow,
                        { borderColor: theme.colors.border },
                        filters.maxBreakeven === option.value && {
                          backgroundColor: theme.colors.primaryLight,
                          borderColor: theme.colors.primary,
                        },
                      ]}
                      onPress={() => setFilters(prev => ({ ...prev, maxBreakeven: option.value }))}
                      activeOpacity={0.8}
                    >
                      <Text
                        style={[
                          styles.optionRowText,
                          { color: theme.colors.text.primary },
                          filters.maxBreakeven === option.value && { color: theme.colors.primary },
                        ]}
                      >
                        {option.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>

              <View style={styles.footer}>
                <TouchableOpacity
                  style={[
                    styles.button,
                    styles.resetButton,
                    { borderColor: theme.colors.border }
                  ]}
                  onPress={handleReset}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.buttonText, { color: theme.colors.text.secondary }]}>
                    Reset
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.button,
                    styles.applyButton,
                    { backgroundColor: theme.colors.primary }
                  ]}
                  onPress={handleApply}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.buttonText, { color: '#FFFFFF' }]}>
                    Apply Filters
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  } as ViewStyle,
  sheet: {
    flex: 1,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 12,
    paddingBottom: 34,
    paddingHorizontal: 20,
    maxHeight: '80%',
  } as ViewStyle,
  handle: {
    width: 40,
    height: 4,
    backgroundColor: '#D1D5DB',
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 16,
  } as ViewStyle,
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  } as ViewStyle,
  title: {
    fontSize: 20,
    fontWeight: '600',
  } as TextStyle,
  closeButton: {
    fontSize: 28,
    lineHeight: 28,
  } as TextStyle,
  content: {
    flex: 1,
  } as ViewStyle,
  contentInner: {
    paddingBottom: 24,
  } as ViewStyle,
  section: {
    marginBottom: 24,
  } as ViewStyle,
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 12,
  } as TextStyle,
  inputLabel: {
    fontSize: 14,
  } as TextStyle,
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  } as ViewStyle,
  sectionHint: {
    fontSize: 13,
    marginTop: 8,
  } as TextStyle,
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
  } as ViewStyle,
  optionRow: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 8,
  } as ViewStyle,
  optionRowText: {
    fontSize: 16,
    textAlign: 'center',
  } as TextStyle,
  footer: {
    flexDirection: 'row',
    gap: 12,
  } as ViewStyle,
  button: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  } as ViewStyle,
  resetButton: {
    borderWidth: 1,
  } as ViewStyle,
  applyButton: {} as ViewStyle,
  buttonText: {
    fontSize: 15,
    fontWeight: '600',
  } as TextStyle,
});
