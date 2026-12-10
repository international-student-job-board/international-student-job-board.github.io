import { render, screen } from '@testing-library/react';
import { JobDetail } from './JobDetail';
import { setOccupationProfiles, setOccupations, setOscaOccupations } from '../references';
import { Job, Salary } from '../types';

const emptySalary: Salary = { source: '' };

// No Testing Library query reaches a fact's containing .fact block from its label text alone.
const factFor = (label: string | RegExp): HTMLElement =>
  // eslint-disable-next-line testing-library/no-node-access
  screen.getByText(label).closest('.fact') as HTMLElement;

// The same, found by the label of the fact's "i" - for labels a tooltip's own text also matches.
const factWithTip = (tip: string): HTMLElement =>
  // eslint-disable-next-line testing-library/no-node-access
  screen.getByLabelText(tip).closest('.fact') as HTMLElement;

const job = (over: Partial<Job> = {}): Job =>
  ({
    id: '7',
    title: 'Senior Applied AI Engineer',
    type: 'Backend development',
    occupationNames: [],
    anzsco2022: [],
    anzsco2013: [],
    anzscoUnitGroups: [],
    anzscoUnitGroupTitles: [],
    oscaCodes: [],
    oscaNames: [],
    city: 'Melbourne',
    state: 'Victoria',
    country: 'Australia',
    posted: '2026-09-07',
    applyUrl: 'https://acme.test/apply',
    employmentType: '',
    jobLevels: [],
    workArrangements: [],
    educationLevels: [],
    salary: emptySalary,
    company: {
      name: 'Acme',
      state: 'Victoria',
      segment: '',
      types: [],
      industries: [],
      website: 'https://acme.test',
      growthStage: '',
      employees: '',
      hqCity: 'Melbourne',
      hqAddress: '',
      tagline: '',
      linkedin: '',
      openings: 1,
      accreditedSponsor: undefined,
      hiresInternationalStudents: undefined,
    },
    ...over,
  }) as Job;

beforeEach(() => {
  setOccupations({});
  setOscaOccupations({});
  setOccupationProfiles([], {});
});

test('the working-conditions facts show what a role carries and "Not specified" otherwise', () => {
  render(
    <JobDetail
      job={job({
        employmentType: 'Full-time',
        jobLevels: ['Senior'],
        workArrangements: ['On-site'],
        educationLevels: ['Bachelor'],
      })}
    />
  );
  expect(factFor('Employment type')).toHaveTextContent('Full-time');
  expect(factFor('Job level')).toHaveTextContent('Senior');
  expect(factFor('Work arrangement')).toHaveTextContent('On-site');
  // Salary was not enriched here.
  expect(factFor('Salary')).toHaveTextContent('Not specified');
  // No stray "Posted" fact in the nutshell (it's already in the header).
  expect(screen.queryByText('Posted')).not.toBeInTheDocument();
});

test('an advertised salary shows the AUD figure, unlinked, and says it is from the advert', () => {
  render(
    <JobDetail
      job={job({
        salary: {
          base: { minAud: 95000, maxAud: 110000, currency: 'AUD' },
          source: 'advert',
        },
      })}
    />
  );
  const fact = factFor('Salary');
  expect(fact).toHaveTextContent('A$95k-A$110k');
  expect(fact).not.toHaveTextContent('~');
  expect(screen.queryByRole('link', { name: /A\$95k/ })).not.toBeInTheDocument();
  expect(screen.getByLabelText('Salary source')).toBeInTheDocument();
  expect(screen.getByText(/stated directly in the job advert/i)).toBeInTheDocument();
});

test('skill level, industries and OSCA unit group come from the occupation index', () => {
  setOscaOccupations({
    '261313': { name: 'Software Engineer', unitGroup: 'Software Programmers' },
  });
  setOccupationProfiles(
    ['Professional, Scientific and Technical Services', 'Financial and Insurance Services'],
    {
      '261313': { skillLevel: '1', industries: [0, 1], jsa: '261313-software-engineers' },
    }
  );
  render(
    <JobDetail
      job={job({ anzsco2022: ['261313'], oscaCodes: ['261313'], oscaNames: ['Software Engineer'] })}
    />
  );

  expect(factWithTip('What the skill level means')).toHaveTextContent('Level 1');
  expect(screen.getByLabelText('What the skill level means')).toBeInTheDocument();

  const industries = factWithTip('Where the industries come from');
  expect(industries).toHaveTextContent('Professional, Scientific and Technical Services');
  expect(screen.getByRole('link', { name: 'Financial and Insurance Services' })).toHaveAttribute(
    'href',
    expect.stringContaining('/industries/financial-and-insurance-services')
  );
  expect(screen.getByLabelText('Where the industries come from')).toBeInTheDocument();
  // Two industries, so the label is plural - and named for the occupation, not the employer.
  expect(industries).toHaveTextContent('Occupation industries');
  // Separated by commas, none after the last.
  expect(industries).toHaveTextContent(
    'Professional, Scientific and Technical Services,Financial and Insurance Services'
  );
  expect(industries.textContent).not.toMatch(/Financial and Insurance Services,/);

  expect(factWithTip('What an OSCA unit group is')).toHaveTextContent('Software Programmers');
  expect(factWithTip('What an OSCA unit group is')).toHaveTextContent('2613');
  expect(screen.getByLabelText('What an OSCA unit group is')).toBeInTheDocument();
});

test('a role with no profile shows "Not specified" for skill level, industry and OSCA unit group', () => {
  render(<JobDetail job={job()} />);
  expect(factWithTip('What the skill level means')).toHaveTextContent('Not specified');
  expect(factWithTip('Where the industries come from')).toHaveTextContent('Not specified');
  expect(factWithTip('What an OSCA unit group is')).toHaveTextContent('Not specified');
});

test("the employer's industry is labelled as the company's, apart from the occupation's", () => {
  const base = job();
  render(<JobDetail job={job({ company: { ...base.company, industries: ['fintech'] } })} />);
  expect(screen.getByText('Company industry')).toBeInTheDocument();
  expect(factWithTip('Where the industries come from')).toHaveTextContent('Occupation industry');
});
