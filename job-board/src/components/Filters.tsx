import { useState } from 'react';
import {
  occupationName,
  occupationListLabel,
  oscaName,
  unitGroupTitle,
  invitedScoreFor,
  skillLevelLabel,
  ANZSCO_NOTE,
  INDUSTRY_NOTE,
  JSA_INDUSTRIES_URL,
  INVITED_ROUND_NOTE,
  LEADS_TO_VISA_NOTE,
  MANUAL_REVIEW_NOTE,
  OCCUPATION_LIST_NOTE,
  OSCA_NOTE,
  SKILL_LEVEL_NOTE,
  SKILL_LEVEL_URL,
  SKILL_OCCUPATION_LIST_URL,
  SKILLSELECT_INVITATION_ROUNDS_URL,
  SPONSOR_NOTE,
  SPONSOR_REGISTER_URL,
  UNIT_GROUP_NOTE,
  VISA_NAMES,
} from '../references';
import { NOT_SPECIFIED, formatMoney } from '../format';
import { prettyLabel, locationLabel } from '../labels';
import { useIsMobile } from '../useMediaQuery';
import { ActiveFilters, ActiveChip } from './ActiveFilters';
import { FilterSelect, SelectOption } from './FilterSelect';
import { RangeFilter } from './RangeFilter';
import { FiltersModal, FilterSection } from './FiltersModal';

const base = process.env.PUBLIC_URL || '';

/** Every list dimension holds an array, so a student can ask for several at once. */
export interface FilterState {
  query: string;
  companies: string[];
  /** Where the role is - "Melbourne, Victoria". */
  jobLocations: string[];
  /** The state that place is in - "Victoria". */
  jobStates: string[];
  types: string[];
  /** Full-time / Part-time / … - a different question from `types`, which is the
   * listings' role category ("Software Development"). */
  employmentTypes: string[];
  jobLevels: string[];
  workArrangements: string[];
  educationLevels: string[];
  /** The employer's industries, from the listing. */
  industries: string[];
  /** The company's own tags - what it makes and how it makes money. */
  companyTypes: string[];
  growthStages: string[];
  /** Where the employer is headquartered, in the same form. */
  hqLocations: string[];
  anzscos: string[];
  invitedOccupations: string[];
  unitGroups: string[];
  oscas: string[];
  /** ABS skill levels of the role's occupations, "1" to "5". */
  skillLevels: string[];
  /** The industries the role's occupation belongs to (Jobs and Skills Australia) - not
   * the employer's, which is `industries`. */
  occupationIndustries: string[];
  occupationLists: string[];
  pathwayVisas: string[];
  /** Each 'yes' | 'no' | '' (not checked yet), any combination. */
  sponsor: string[];
  students: string[];
  /** Only roles posted within this many days; 0 means any age. */
  postedWithinDays: number;
  /** AUD bounds on pay; 0 at either end means unbounded there. */
  salaryMin: number;
  salaryMax: number;
}

/** The list-valued keys, which are exactly the keys of FilterOptions. */
export type FilterListKey =
  | 'companies'
  | 'jobLocations'
  | 'jobStates'
  | 'types'
  | 'employmentTypes'
  | 'jobLevels'
  | 'workArrangements'
  | 'educationLevels'
  | 'industries'
  | 'companyTypes'
  | 'growthStages'
  | 'hqLocations'
  | 'anzscos'
  | 'invitedOccupations'
  | 'unitGroups'
  | 'oscas'
  | 'skillLevels'
  | 'occupationIndustries'
  | 'occupationLists'
  | 'pathwayVisas'
  | 'sponsor'
  | 'students';

export type FilterOptions = Record<FilterListKey, string[]>;

/** "261313" -> "261313 - Software Engineer"; the bare code if we can't name it. */
const codeLabel = (code: string, name: string) => (name ? `${code} - ${name}` : code);
const anzscoLabel = (code: string) => codeLabel(code, occupationName(code));

const invitedOccupationLabel = (code: string) => {
  const score = invitedScoreFor(code);
  const label = anzscoLabel(code);
  return score === undefined ? label : `${label} - Min score is ${score}`;
};

const unitGroupLabel = (code: string) => codeLabel(code, unitGroupTitle(code));
const oscaLabel = (code: string) => codeLabel(code, oscaName(code));

// "189" -> "189 - Skilled Independent".
const visaLabel = (code: string) => {
  const name = VISA_NAMES[code.trim()];
  return name ? `${code} - ${name}` : code;
};

export const POSTED_WINDOWS = [
  { value: '1', label: 'Last 24 hours' },
  { value: '2', label: 'Last 2 days' },
  { value: '7', label: 'Last 7 days' },
  { value: '14', label: 'Last 14 days' },
  { value: '30', label: 'Last month' },
  { value: '60', label: 'Last 2 months' },
];

/** The rungs the salary range offers, in AUD. */
export const SALARY_STEPS = [40_000, 60_000, 80_000, 100_000, 120_000, 150_000, 200_000, 250_000];

export const SALARY_NOTE =
  'Only salaries stated in the job advert are shown. Roles whose advert gives none ' +
  'are left out when a salary range is picked.';

/** The three answers the two hand-checked columns can hold. */
export const answerLabel = (value: string) =>
  value === 'yes' ? 'Yes' : value === 'no' ? 'No' : 'Not checked yet';

interface FieldMeta {
  key: FilterListKey;
  label: string;
  format?: (value: string) => string;
  tooltip?: string;
  /** A source the tooltip points to, as a clickable line inside the bubble. */
  tooltipLink?: { label: string; href: string };
  accent?: boolean;
}

const INVITATION_ROUND_LINK = {
  label: 'SkillSelect invitation rounds (Home Affairs)',
  href: SKILLSELECT_INVITATION_ROUNDS_URL,
};
const SPONSOR_REGISTER_LINK = {
  label: 'Home Affairs sponsor register (PDF)',
  href: SPONSOR_REGISTER_URL,
};
const OCCUPATION_LIST_LINK = {
  label: 'Skill occupation list (Home Affairs)',
  href: SKILL_OCCUPATION_LIST_URL,
};

const FIELDS: FieldMeta[] = [
  { key: 'companies', label: 'Company' },
  { key: 'jobLocations', label: 'Job location', format: locationLabel },
  { key: 'jobStates', label: 'Job state' },
  { key: 'types', label: 'Job type', format: prettyLabel },
  { key: 'employmentTypes', label: 'Employment type' },
  { key: 'jobLevels', label: 'Job level' },
  { key: 'workArrangements', label: 'Work arrangement' },
  { key: 'educationLevels', label: 'Education' },
  { key: 'industries', label: 'Company industry', format: prettyLabel },
  { key: 'companyTypes', label: 'Model & tech', format: prettyLabel },
  { key: 'growthStages', label: 'Stage', format: prettyLabel },
  { key: 'hqLocations', label: 'Employer HQ location', format: locationLabel },
  { key: 'anzscos', label: 'ANZSCO occupations', format: anzscoLabel, tooltip: ANZSCO_NOTE },
  {
    key: 'invitedOccupations',
    label: 'In the latest invitation round',
    format: invitedOccupationLabel,
    tooltip: INVITED_ROUND_NOTE,
    tooltipLink: INVITATION_ROUND_LINK,
    accent: true,
  },
  {
    key: 'unitGroups',
    label: 'ANZSCO unit group',
    format: unitGroupLabel,
    tooltip: UNIT_GROUP_NOTE,
  },
  { key: 'oscas', label: 'OSCA occupations', format: oscaLabel, tooltip: OSCA_NOTE },
  {
    key: 'skillLevels',
    label: 'Skill level',
    format: skillLevelLabel,
    tooltip: SKILL_LEVEL_NOTE,
    tooltipLink: { label: 'ANZSCO skill levels (ABS)', href: SKILL_LEVEL_URL },
  },
  {
    key: 'occupationIndustries',
    label: 'Occupation industry',
    tooltip: INDUSTRY_NOTE,
    tooltipLink: {
      label: 'Industry profiles (Jobs and Skills Australia)',
      href: JSA_INDUSTRIES_URL,
    },
  },
  {
    key: 'occupationLists',
    label: 'Occupation list',
    format: occupationListLabel,
    tooltip: OCCUPATION_LIST_NOTE,
  },
  {
    key: 'pathwayVisas',
    label: 'Leads to visa',
    format: visaLabel,
    tooltip: LEADS_TO_VISA_NOTE,
    tooltipLink: OCCUPATION_LIST_LINK,
  },
  {
    key: 'sponsor',
    label: 'Accredited sponsor',
    format: answerLabel,
    tooltip: SPONSOR_NOTE,
    tooltipLink: SPONSOR_REGISTER_LINK,
    accent: true,
  },
  {
    key: 'students',
    label: 'Hires international students and graduates',
    format: answerLabel,
    tooltip: MANUAL_REVIEW_NOTE,
    accent: true,
  },
];

const FIELD_BY_KEY = new Map(FIELDS.map((f) => [f.key, f]));

/**
 * Every filter, in sections - the ones on the bar included, so the dialog is the one place that
 * holds them all. Only the search box stays on the bar alone.
 */
const MODAL_GROUPS: { title: string; keys: (FilterListKey | 'posted' | 'salary')[] }[] = [
  {
    title: 'Visa and sponsorship',
    keys: ['students', 'sponsor', 'invitedOccupations', 'pathwayVisas'],
  },
  { title: 'Where', keys: ['jobStates', 'jobLocations', 'hqLocations'] },
  { title: 'When', keys: ['posted'] },
  { title: 'Salary', keys: ['salary'] },
  {
    title: 'The role',
    keys: ['types', 'employmentTypes', 'jobLevels', 'workArrangements', 'educationLevels'],
  },
  { title: 'The employer', keys: ['companies', 'industries', 'companyTypes', 'growthStages'] },
  {
    title: 'Occupation',
    keys: [
      'anzscos',
      'unitGroups',
      'oscas',
      'skillLevels',
      'occupationIndustries',
      'occupationLists',
    ],
  },
];

const listCount = (filters: FilterState) =>
  FIELDS.reduce((total, field) => total + filters[field.key].length, 0);

/** How many filters are narrowing the list right now. */
export function countActiveFilters(filters: FilterState): number {
  return (
    listCount(filters) +
    (filters.postedWithinDays > 0 ? 1 : 0) +
    (filters.salaryMin > 0 || filters.salaryMax > 0 ? 1 : 0) +
    (filters.query.trim() ? 1 : 0)
  );
}

/** How many of the dialog's filters are set - the count on the "All filters" button. Everything
 * but the search, which lives only on the bar. */
function countModalFilters(filters: FilterState): number {
  return countActiveFilters(filters) - (filters.query.trim() ? 1 : 0);
}

interface Props {
  filters: FilterState;
  options: FilterOptions;
  /** How many roles each option would leave, keyed by filter then by value. */
  counts?: Partial<Record<FilterListKey | 'postedWithinDays', Map<string, number>>>;
  resultCount: number;
  onChange: (next: FilterState) => void;
  onClear: () => void;
}

/** A blank value is the "not specified" marker; it needs a readable label. */
const optionLabel = (value: string, format?: (v: string) => string) =>
  (format ? format(value) : value) || NOT_SPECIFIED;

export function Filters({ filters, options, counts, resultCount, onChange, onClear }: Props) {
  const [modalOpen, setModalOpen] = useState(false);
  const isMobile = useIsMobile();
  const set = (patch: Partial<FilterState>) => onChange({ ...filters, ...patch });

  const toOptions = (key: FilterListKey, format?: (v: string) => string): SelectOption[] =>
    options[key].map((value) => ({
      value,
      label: optionLabel(value, format),
      count: counts?.[key]?.get(value) ?? 0,
    }));

  // A plain multi-select for one field, on the bar or in the modal.
  const select = (key: FilterListKey, overlay: boolean) => {
    const field = FIELD_BY_KEY.get(key);
    if (!field) return null;
    const el = (
      <FilterSelect
        label={field.label}
        tooltip={field.tooltip}
        tooltipLink={field.tooltipLink}
        searchable={!isMobile}
        overlay={overlay}
        options={toOptions(key, field.format)}
        selected={filters[key]}
        onChange={(next) => set({ [key]: next } as Partial<FilterState>)}
      />
    );
    return field.accent ? (
      <div className={`fselect-sponsor${filters[key].length ? ' is-set' : ''}`}>{el}</div>
    ) : (
      el
    );
  };

  // Posted and salary aren't lists, so they are drawn here rather than by `select`. Salary is a
  // popover on the bar and laid out in place in the dialog.
  const posted = (overlay: boolean) => (
    <FilterSelect
      label="Posted"
      multiple={false}
      searchable={false}
      overlay={overlay}
      options={POSTED_WINDOWS.map((w) => ({
        ...w,
        count: counts?.postedWithinDays?.get(w.value) ?? 0,
      }))}
      selected={filters.postedWithinDays > 0 ? [String(filters.postedWithinDays)] : []}
      onChange={(next) => set({ postedWithinDays: Number(next[0] ?? 0) })}
    />
  );

  const salary = (inline: boolean) => (
    <RangeFilter
      label="Salary"
      value={{ min: filters.salaryMin, max: filters.salaryMax }}
      onChange={(next) => set({ salaryMin: next.min, salaryMax: next.max })}
      steps={SALARY_STEPS}
      format={(aud) => formatMoney(aud)}
      tooltip={SALARY_NOTE}
      inline={inline}
    />
  );

  // Every applied filter gets its own chip below the bar.
  const chips: ActiveChip[] = [];
  FIELDS.forEach((field) => {
    filters[field.key].forEach((value) => {
      chips.push({
        id: `${field.key}:${value}`,
        field: field.label,
        value: optionLabel(value, field.format),
        remove: () =>
          set({
            [field.key]: filters[field.key].filter((v) => v !== value),
          } as Partial<FilterState>),
      });
    });
  });
  if (filters.postedWithinDays > 0) {
    chips.push({
      id: 'posted',
      field: 'Posted',
      value: POSTED_WINDOWS.find((w) => w.value === String(filters.postedWithinDays))?.label ?? '',
      remove: () => set({ postedWithinDays: 0 }),
    });
  }
  if (filters.salaryMin > 0 || filters.salaryMax > 0) {
    chips.push({
      id: 'salary',
      field: 'Salary',
      value: `${filters.salaryMin > 0 ? formatMoney(filters.salaryMin) : 'Any'} - ${
        filters.salaryMax > 0 ? formatMoney(filters.salaryMax) : 'Any'
      }`,
      remove: () => set({ salaryMin: 0, salaryMax: 0 }),
    });
  }

  const modalCount = countModalFilters(filters);

  return (
    <div className="filterbar" role="search">
      <div className="filter-row">
        <div className="filter-search">
          <label className="visually-hidden" htmlFor="job-search">
            Search jobs
          </label>
          <img
            className="search-icon"
            src={`${base}/icons/magifying-glass.svg`}
            alt=""
            aria-hidden="true"
            width={18}
            height={18}
          />
          <input
            id="job-search"
            type="search"
            placeholder="Search title, company, place or level"
            value={filters.query}
            onChange={(e) => set({ query: e.target.value })}
          />
        </div>

        {/* Sponsor and students lead, in the companies page's order; every one of these is in
            the dialog too. */}
        {select('sponsor', false)}
        {select('students', false)}
        {select('jobStates', false)}
        {posted(false)}
        {select('invitedOccupations', false)}
        {select('anzscos', false)}
        {select('pathwayVisas', false)}
        {salary(false)}

        <button
          type="button"
          className={`more-filters${modalCount ? ' is-set' : ''}`}
          onClick={() => setModalOpen(true)}
        >
          All filters
          {modalCount > 0 && <span className="more-filters-count">{modalCount}</span>}
        </button>
      </div>

      <ActiveFilters chips={chips} onClear={onClear} />

      <FiltersModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onClear={onClear}
        resultCount={resultCount}
        resultNoun="role"
      >
        {MODAL_GROUPS.map((group) => (
          <FilterSection
            title={group.title}
            tooltip={group.keys.includes('salary') ? SALARY_NOTE : undefined}
            key={group.title}
          >
            {group.keys.map((key) => (
              <div className={`fmodal-control${key === 'salary' ? ' is-wide' : ''}`} key={key}>
                {key === 'posted'
                  ? posted(true)
                  : key === 'salary'
                    ? salary(true)
                    : select(key, true)}
              </div>
            ))}
          </FilterSection>
        ))}
      </FiltersModal>
    </div>
  );
}
