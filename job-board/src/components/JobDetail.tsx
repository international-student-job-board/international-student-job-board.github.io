import { Fragment, Suspense, lazy, useState } from 'react';
import { Job, Salary, hasSalary, jobLocation } from '../types';
import { trackApply } from '../analytics';
import { formatDate, formatSalaryAud, orNotSpecified, NOT_SPECIFIED } from '../format';
import {
  visaUrl,
  resolveOccupations,
  pathwayVisasFor,
  assessorsFor,
  occupationListsFor,
  occupationListUrl,
  occupationListLabel,
  industriesFor,
  INDUSTRY_NOTE,
  JSA_INDUSTRIES_URL,
  OSCA_CLASSIFICATION_URL,
  OSCA_UNIT_GROUP_NOTE,
  oscaUnitGroupsFor,
  SALARY_NOTE,
  SKILL_LEVEL_NOTE,
  SKILL_LEVEL_URL,
  skillLevelsFor,
  OCCUPATION_LIST_NOTE,
  resolveOsca,
  unitGroupsFor,
  unitGroupUrl,
  ANZSCO_NOTE,
  INVITED_ROUND_NOTE,
  invitationRoundLabel,
  LEADS_TO_VISA_NOTE,
  OSCA_NOTE,
  SKILL_OCCUPATION_LIST_URL,
  SKILLSELECT_INVITATION_ROUNDS_URL,
  SPONSOR_NOTE,
  SPONSOR_REGISTER_URL,
  UNIT_GROUP_NOTE,
  VISA_DISCLAIMER,
} from '../references';
import { InfoTooltip } from './InfoTooltip';
import { ShareJob } from './ShareJob';
import { jobShareUrl } from '../App';
import { OUTBOUND, outboundHref, emailApplyHref, safeHref } from '../outbound';
import { SITE_NAME, SITE_URL } from '../links';
import { prettyLabels } from '../labels';

/** Leaflet is the largest thing the site can load, so it waits to be asked. */
const EmployerMap = lazy(() => import('./EmployerMap').then((m) => ({ default: m.EmployerMap })));

// The skilled-migration lists an occupation sits on.
function OccupationLists({ lists }: { lists: string[] }) {
  if (!lists.length) return <>Not specified</>;
  return (
    <span className="value-list">
      {lists.map((list) => {
        const href = occupationListUrl(list);
        const label = occupationListLabel(list);
        return href ? (
          <a
            key={list}
            className="value-chip value-chip-link"
            href={href}
            target="_blank"
            rel="noopener"
            referrerPolicy="strict-origin-when-cross-origin"
            title={`${label} - official Home Affairs page`}
          >
            {list}
          </a>
        ) : (
          <span key={list} className="value-chip" title={label}>
            {list}
          </span>
        );
      })}
    </span>
  );
}

// Each visa code links to its official Home Affairs listing when we know the page; unknown
// codes stay as plain (unclickable) pills.
function Pills({ items }: { items: string[] }) {
  if (!items.length) return <>Not specified</>;
  return (
    <span className="pill-list">
      {items.map((v) => {
        const href = visaUrl(v);
        return href ? (
          <a
            key={v}
            className="pill pill-link"
            href={href}
            target="_blank"
            rel="noopener"
            referrerPolicy="strict-origin-when-cross-origin"
            title={`Subclass ${v} - official Home Affairs page`}
          >
            {v}
          </a>
        ) : (
          <span key={v} className="pill">
            {v}
          </span>
        );
      })}
    </span>
  );
}

/** A role's occupations, each with the codes it is known by: */
function Occupations({ occupations }: { occupations: ReturnType<typeof resolveOccupations> }) {
  if (!occupations.length) return <>Not specified</>;
  return (
    <span className="fact-values">
      {occupations.map((occ) => (
        <span className="occupation" key={occ.name || occ.codes[0]?.code}>
          {occ.name && (
            <span className="occupation-name">
              {occ.codes[0]?.code} {occ.name}
            </span>
          )}
          <span className="occupation-codes">
            {occ.name ? ' (' : ''}
            {occ.codes.map((c, i) => {
              const text = `${c.version}`;
              return (
                <Fragment key={`${c.version}-${c.code}`}>
                  {i > 0 && ', '}
                  {c.href ? (
                    <a
                      className="reference-link"
                      href={c.href}
                      target="_blank"
                      rel="noopener"
                      referrerPolicy="strict-origin-when-cross-origin"
                      title={`${occ.name || c.code} in the ABS ANZSCO ${c.version} classification`}
                    >
                      {text}
                    </a>
                  ) : (
                    text
                  )}
                </Fragment>
              );
            })}
            {occ.name ? ')' : ''}
          </span>
        </span>
      ))}
    </span>
  );
}

/** "Software Engineer (261313)", linked where we know the page. */
function CodedOccupation({
  name,
  code,
  href,
  title,
}: {
  name: string;
  code: string;
  href?: string;
  title: string;
}) {
  const link = href ? (
    <a
      className="reference-link"
      href={href}
      target="_blank"
      rel="noopener"
      referrerPolicy="strict-origin-when-cross-origin"
      title={title}
    >
      {code}
    </a>
  ) : (
    code
  );

  return (
    <span className="occupation">
      {name && <span className="occupation-name">{name}</span>}
      <span className="occupation-codes">
        {name ? ' (' : ''}
        {link}
        {name ? ')' : ''}
      </span>
    </span>
  );
}

// A single free-text value that becomes a link out to its official source when we can
// resolve one.
function Reference({ text, href }: { text: string; href?: string }) {
  if (!text) return <>Not specified</>;
  const safe = safeHref(href ?? '');
  if (!safe) return <>{text}</>;
  return (
    <a
      className="reference-link"
      href={safe}
      target="_blank"
      rel="noopener"
      referrerPolicy="strict-origin-when-cross-origin"
    >
      {text}
    </a>
  );
}

/** yes / no / nobody has checked - said in words rather than left blank. */
function Answer({ value, yes, no }: { value: boolean | undefined; yes: string; no: string }) {
  if (value === true) return <>{yes}</>;
  if (value === false) return <>{no}</>;
  return <>Not checked yet</>;
}

/** A role's advertised base pay, as a single AUD figure or range. */
function SalaryFact({ salary }: { salary: Salary }) {
  return <dd className="fact-value">{formatSalaryAud(salary) || NOT_SPECIFIED}</dd>;
}

// Apply action.
function ApplyButton({ job }: { job: Job }) {
  const { applyUrl: url, title: jobTitle } = job;
  const isEmail = url.trim().toLowerCase().startsWith('mailto:');
  const href = isEmail
    ? emailApplyHref(url, jobTitle, SITE_NAME, SITE_URL)
    : outboundHref(url, 'apply');

  // A link we can't safely build is no link at all - an empty href would just reload the
  // page and look like the button is broken.
  if (!href) {
    return <p className="apply-note">This role has no working application link yet.</p>;
  }

  return (
    <a
      className={`btn btn-primary${isEmail ? ' btn-email' : ''}`}
      href={href}
      onClick={() => trackApply(job, isEmail ? 'email' : 'site')}
      {...(isEmail ? {} : OUTBOUND)}
    >
      {isEmail ? (
        <>
          <span className="btn-icon btn-icon-mail" aria-hidden="true" />
          Apply by email
        </>
      ) : (
        <>
          Apply on employer site
          <span className="btn-icon btn-icon-end" aria-hidden="true">
            ↗
          </span>
        </>
      )}
    </a>
  );
}

/**
 * `titleLevel` is which heading the role's title is. A page has one <h1>, and which element
 * it is depends on what the page is: on a role's own address that is the role's title, but on
 * the board it is the board's headline, and the role showing beside the list is one item under
 * it. The two look identical - the size comes from .detail-title, not from the tag - so this
 * only decides what a search engine and a screen reader take the page to be about.
 */
export function JobDetail({ job, titleLevel = 1 }: { job: Job; titleLevel?: 1 | 2 }) {
  const Title = titleLevel === 1 ? 'h1' : 'h2';
  const { company } = job;
  const [mapOpen, setMapOpen] = useState(false);
  const occupations = resolveOccupations(job);
  const invitedRound = invitationRoundLabel();
  const applyByEmail = job.applyUrl.trim().toLowerCase().startsWith('mailto:');
  const pathwayVisas = pathwayVisasFor(job);
  const assessors = assessorsFor(job);
  const lists = occupationListsFor(job);
  const osca = resolveOsca(job);
  // Shown only when there is no six-digit occupation to show instead: a role
  // that has one is already inside its unit group, and saying so twice is a
  // row that adds nothing.
  const unitGroups = unitGroupsFor(job);
  const companyHref = outboundHref(company.website, 'employer');
  const skillLevels = skillLevelsFor(job);
  const { industries, source: industrySource } = industriesFor(job);
  const oscaUnitGroups = oscaUnitGroupsFor(job);

  return (
    <article className="job-detail" aria-labelledby="job-detail-title">
      <header className="detail-head">
        <p className="detail-company">
          {companyHref ? (
            <a
              className="company-link"
              href={companyHref}
              target="_blank"
              rel="noopener"
              referrerPolicy="strict-origin-when-cross-origin"
            >
              {company.name}
            </a>
          ) : (
            company.name
          )}
        </p>

        <Title id="job-detail-title" className="detail-title">
          {job.title}
        </Title>

        <div className="detail-meta">
          <span className="detail-posted">
            {job.posted ? `Posted ${formatDate(job.posted)}` : 'Not specified'}
          </span>
          {company.accreditedSponsor && (
            <span className="flag flag-sponsor">Accredited sponsor</span>
          )}
          {company.hiresInternationalStudents && (
            <span className="flag flag-sponsor">Hires international students and graduates</span>
          )}
          {job.invitedScore !== undefined && (
            <span className="flag flag-sponsor">In the latest invitation round</span>
          )}
          <ShareJob url={jobShareUrl(job.id)} title={job.title} />
        </div>
      </header>

      <div className="detail-main">
        <section>
          <h2 className="detail-heading">In a nutshell</h2>
          <dl className="detail-facts">
            <div className="fact">
              <dt className="fact-label">Job type</dt>
              <dd className="fact-value">{orNotSpecified(job.type)}</dd>
            </div>
            <div className="fact">
              <dt className="fact-label">Employment type</dt>
              <dd className="fact-value">{orNotSpecified(job.employmentType)}</dd>
            </div>
            <div className="fact">
              <dt className="fact-label">Job level</dt>
              <dd className="fact-value">
                {job.jobLevels.length === 0 ? (
                  NOT_SPECIFIED
                ) : (
                  <span className="value-list">
                    {job.jobLevels.map((level) => (
                      <span key={level} className="value-chip">
                        {level}
                      </span>
                    ))}
                  </span>
                )}
              </dd>
            </div>
            <div className="fact">
              <dt className="fact-label">Work arrangement</dt>
              <dd className="fact-value">
                {job.workArrangements.length === 0 ? (
                  NOT_SPECIFIED
                ) : (
                  <span className="value-list">
                    {job.workArrangements.map((arrangement) => (
                      <span key={arrangement} className="value-chip">
                        {arrangement}
                      </span>
                    ))}
                  </span>
                )}
              </dd>
            </div>
            <div className="fact">
              <dt className="fact-label">
                Salary{' '}
                {hasSalary(job.salary) && (
                  <InfoTooltip text={SALARY_NOTE} label="Salary source" placement="bottom" />
                )}
              </dt>
              {hasSalary(job.salary) ? (
                <SalaryFact salary={job.salary} />
              ) : (
                <dd className="fact-value">{NOT_SPECIFIED}</dd>
              )}
            </div>
            <div className="fact">
              <dt className="fact-label">Education</dt>
              <dd className="fact-value">
                {job.educationLevels.length === 0 ? (
                  NOT_SPECIFIED
                ) : (
                  <span className="value-list">
                    {job.educationLevels.map((level) => (
                      <span key={level} className="value-chip">
                        {level}
                      </span>
                    ))}
                  </span>
                )}
              </dd>
            </div>
            <div className="fact">
              <dt className="fact-label">Location</dt>
              <dd className="fact-value">{orNotSpecified(jobLocation(job))}</dd>
            </div>
          </dl>
        </section>

        <section className="visa-box" aria-labelledby="visa-heading">
          <h2 id="visa-heading">
            Visa &amp; pathway{' '}
            <InfoTooltip
              text={VISA_DISCLAIMER}
              label="Visa guidance disclaimer"
              placement="bottom"
            />
          </h2>
          <dl className="visa-facts">
            <div className="fact">
              <dt className="fact-label">
                In the latest invitation round{' '}
                <InfoTooltip
                  text={INVITED_ROUND_NOTE}
                  link={{
                    label: 'SkillSelect invitation rounds (Home Affairs)',
                    href: SKILLSELECT_INVITATION_ROUNDS_URL,
                  }}
                  label="What this means"
                  placement="bottom"
                />
              </dt>
              <dd className="fact-value">
                {job.invitedScore !== undefined ? (
                  <a
                    className="value-chip value-chip-link"
                    href={SKILLSELECT_INVITATION_ROUNDS_URL}
                    target="_blank"
                    rel="noopener"
                    referrerPolicy="strict-origin-when-cross-origin"
                    title="SkillSelect invitation rounds - official Home Affairs page"
                  >
                    Yes, min score {job.invitedScore}
                    {invitedRound && ` (${invitedRound})`}
                  </a>
                ) : occupations.length > 0 ? (
                  // An occupation was matched but carries no score, which is the round
                  // saying so rather than us not having checked - unlike the sponsor and
                  // student columns, this isn't a "nobody's looked yet" gap.
                  `Not invited in the latest round${invitedRound ? ` (${invitedRound})` : ''}`
                ) : (
                  NOT_SPECIFIED
                )}
              </dd>
            </div>
            <div className="fact">
              <dt className="fact-label">
                ANZSCO Occupation{occupations.length > 1 ? 's' : ''}{' '}
                <InfoTooltip text={ANZSCO_NOTE} label="What ANZSCO stands for" placement="bottom" />
              </dt>
              <dd className="fact-value">
                <Occupations occupations={occupations} />
              </dd>
            </div>
            <div className="fact">
              <dt className="fact-label">
                Skill level{' '}
                <InfoTooltip
                  text={SKILL_LEVEL_NOTE}
                  link={{ label: 'ANZSCO skill levels (ABS)', href: SKILL_LEVEL_URL }}
                  label="What the skill level means"
                  placement="bottom"
                />
              </dt>
              <dd className="fact-value">
                {skillLevels.length
                  ? skillLevels.map((l) => `Level ${l}`).join(', ')
                  : NOT_SPECIFIED}
              </dd>
            </div>
            <div className="fact">
              <dt className="fact-label">
                ANZSCO unit group{unitGroups.length > 1 ? 's' : ''}{' '}
                <InfoTooltip
                  text={UNIT_GROUP_NOTE}
                  label="What a unit group is"
                  placement="bottom"
                />
              </dt>
              <dd className="fact-value">
                {unitGroups.length === 0 ? (
                  NOT_SPECIFIED
                ) : (
                  <span className="fact-values">
                    {unitGroups.map((group) => (
                      <CodedOccupation
                        key={group.code}
                        name={group.title}
                        code={group.code}
                        href={unitGroupUrl(group.code)}
                        title={`ANZSCO unit group ${group.code} on the ABS classification`}
                      />
                    ))}
                  </span>
                )}
              </dd>
            </div>
            <div className="fact">
              <dt className="fact-label">
                OSCA occupation{osca.length > 1 ? 's' : ''}{' '}
                <InfoTooltip text={OSCA_NOTE} label="What OSCA stands for" placement="bottom" />
              </dt>
              <dd className="fact-value">
                {osca.length === 0 ? (
                  NOT_SPECIFIED
                ) : (
                  <span className="fact-values">
                    {osca.map((o) => (
                      <CodedOccupation
                        key={o.code}
                        name={o.name}
                        code={o.code}
                        href={o.href}
                        title={`${o.name || o.code} on the ABS OSCA classification`}
                      />
                    ))}
                  </span>
                )}
              </dd>
            </div>
            <div className="fact">
              <dt className="fact-label">
                OSCA unit group{oscaUnitGroups.length > 1 ? 's' : ''}{' '}
                <InfoTooltip
                  text={OSCA_UNIT_GROUP_NOTE}
                  link={{ label: 'OSCA classification (ABS)', href: OSCA_CLASSIFICATION_URL }}
                  label="What an OSCA unit group is"
                  placement="bottom"
                />
              </dt>
              <dd className="fact-value">
                {oscaUnitGroups.length === 0 ? (
                  NOT_SPECIFIED
                ) : (
                  <span className="fact-values">
                    {oscaUnitGroups.map((group) => (
                      <CodedOccupation
                        key={group.code}
                        name={group.title}
                        code={group.code}
                        href={group.href}
                        title={`OSCA unit group ${group.code} on the ABS classification`}
                      />
                    ))}
                  </span>
                )}
              </dd>
            </div>
            <div className="fact">
              <dt className="fact-label">
                {industries.length > 1 ? 'Occupation industries' : 'Occupation industry'}{' '}
                <InfoTooltip
                  text={INDUSTRY_NOTE}
                  link={
                    industrySource ?? {
                      label: 'Industry profiles (Jobs and Skills Australia)',
                      href: JSA_INDUSTRIES_URL,
                    }
                  }
                  label="Where the industries come from"
                  placement="bottom"
                />
              </dt>
              <dd className="fact-value">
                {industries.length === 0 ? (
                  NOT_SPECIFIED
                ) : (
                  <span className="fact-values">
                    {/* One per line, each but the last followed by a comma - the comma
                        outside the link, so it isn't underlined with it. */}
                    {industries.map((i, index) => (
                      <span key={i.name}>
                        <Reference text={i.name} href={i.href} />
                        {index < industries.length - 1 && ','}
                      </span>
                    ))}
                  </span>
                )}
              </dd>
            </div>
            <div className="fact">
              <dt className="fact-label">
                Can lead to{' '}
                <InfoTooltip
                  text={LEADS_TO_VISA_NOTE}
                  link={{
                    label: 'Skill occupation list (Home Affairs)',
                    href: SKILL_OCCUPATION_LIST_URL,
                  }}
                  label="What this means"
                  placement="bottom"
                />
              </dt>
              <dd className="fact-value">
                <Pills items={pathwayVisas} />
              </dd>
            </div>
            <div className="fact">
              <dt className="fact-label">
                Occupation lists{' '}
                <InfoTooltip
                  placement="bottom"
                  label="What the occupation lists mean"
                  text={
                    lists.length ? lists.map(occupationListLabel).join('\n') : OCCUPATION_LIST_NOTE
                  }
                />
              </dt>
              <dd className="fact-value">
                <OccupationLists lists={lists} />
              </dd>
            </div>
            <div className="fact">
              <dt className="fact-label">Skills assessment{assessors.length > 1 ? 's' : ''}</dt>
              <dd className="fact-value">
                {assessors.length === 0 ? (
                  'Not specified'
                ) : (
                  <span className="fact-values">
                    {assessors.map((a) => (
                      <Reference key={a.name} text={a.name} href={a.url} />
                    ))}
                  </span>
                )}
              </dd>
            </div>
            <div className="fact">
              <dt className="fact-label">
                Accredited sponsor{' '}
                <InfoTooltip
                  text={SPONSOR_NOTE}
                  link={{
                    label: 'Home Affairs sponsor register (PDF)',
                    href: SPONSOR_REGISTER_URL,
                  }}
                  label="What this means"
                  placement="bottom"
                />
              </dt>
              <dd className="fact-value">
                <Answer value={company.accreditedSponsor} yes="Yes" no="No" />
              </dd>
            </div>
            <div className="fact">
              <dt className="fact-label">Hires international students and graduates</dt>
              <dd className="fact-value">
                <Answer value={company.hiresInternationalStudents} yes="Yes" no="No" />
              </dd>
            </div>
          </dl>

          <div className="detail-actions detail-actions-inline">
            <ApplyButton job={job} />
          </div>
        </section>

        <section className="detail-section">
          <h2>About the employer</h2>
          {company.tagline && <p className="detail-about">{company.tagline}</p>}
          <dl className="detail-facts">
            {company.industries.length > 0 && (
              <div className="fact">
                <dt className="fact-label">
                  {company.industries.length > 1 ? 'Company industries' : 'Company industry'}
                </dt>
                <dd className="fact-value">{prettyLabels(company.industries).join(', ')}</dd>
              </div>
            )}
            {company.types.length > 0 && (
              <div className="fact">
                <dt className="fact-label">Model &amp; tech</dt>
                <dd className="fact-value">{prettyLabels(company.types).join(', ')}</dd>
              </div>
            )}
            {company.growthStage && (
              <div className="fact">
                <dt className="fact-label">Stage</dt>
                <dd className="fact-value">
                  {prettyLabels([company.segment, company.growthStage].filter(Boolean)).join(' · ')}
                </dd>
              </div>
            )}
            {company.employees && (
              <div className="fact">
                <dt className="fact-label">Employees</dt>
                <dd className="fact-value">{company.employees}</dd>
              </div>
            )}
            {company.state && (
              <div className="fact">
                <dt className="fact-label">State</dt>
                <dd className="fact-value">{company.state}</dd>
              </div>
            )}
            {(company.hqAddress || company.hqCity) && (
              <div className="fact fact-location">
                <dt className="fact-label">Location</dt>
                <dd className="fact-value">
                  {company.hqAddress || company.hqCity}
                  {company.hqAddress && (
                    <details
                      className="employer-location"
                      onToggle={(e) => setMapOpen((e.target as HTMLDetailsElement).open)}
                    >
                      <summary>Map</summary>
                      {mapOpen && (
                        <Suspense fallback={<p className="panel-note">Loading the map . . .</p>}>
                          <EmployerMap address={company.hqAddress} state={company.state} />
                        </Suspense>
                      )}
                    </details>
                  )}
                </dd>
              </div>
            )}
          </dl>
        </section>
      </div>

      <aside className="detail-side">
        <div className="detail-actions">
          <ApplyButton job={job} />
          <p className="apply-note">
            {applyByEmail
              ? 'Applications for this role are sent by email to the employer.'
              : "Applications are handled on the employer's preferred website."}
          </p>
          <p className="apply-note">
            The decision to hire, or to sponsor a visa for, an international student or graduate
            rests with the employer alone.
          </p>
        </div>
      </aside>
    </article>
  );
}
