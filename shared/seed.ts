import { edgeId } from './graphOps';
import { withLayout } from './layout';
import type { FeatureEdge, FeatureGroupId, FeatureNode, Graph } from './types';

type MinorSeed = [id: string, label: string, icon: string, description: string];
interface MajorSeed {
  id: string;
  label: string;
  group: FeatureGroupId;
  icon: string;
  tagline?: string;
  description: string;
  minors: MinorSeed[];
}

const HUB: FeatureNode = {
  id: 'hermaion-labs',
  label: 'Hermaion Labs',
  size: 'hub',
  group: 'core',
  icon: 'sparkles',
  tagline: 'Outsourced GTM for deep tech',
  description:
    'The outsourced go-to-market team for hardware and deep-tech startups that have a working prototype but are stuck between pilot and first paid order. Four IIT Kanpur students, an AI agent stack and a strict set of guardrails.',
};

// Ring order is chosen so cross-links stay short: Guardrails sits next to the AI stack,
// the three upsell offers are neighbours, and Customer Acquisition sits next to the
// Incubator programme.
const MAJORS: MajorSeed[] = [
  {
    id: 'readiness-diagnostic',
    label: 'Readiness Diagnostic',
    group: 'offers',
    icon: 'scan-search',
    tagline: '₹10k · 1 week',
    description:
      'A one-week, fixed-fee review of whether a startup is ready to sell, and to whom. It is the low-risk entry offer that earns trust and feeds the GTM Sprint.',
    minors: [
      ['rd-readiness-review', 'Product and readiness review', 'microscope', 'We study the prototype, pilot results and pricing to judge how close the product is to something a buyer can actually purchase.'],
      ['rd-buyer-types', '3 best buyer types', 'target', 'We narrow the market down to the three buyer profiles most likely to pay soon, with the reasoning for each.'],
      ['rd-target-companies', '30 named target companies', 'building-2', 'A researched list of 30 real companies that fit those buyer types, with the right role to contact at each.'],
      ['rd-value-pitch', 'Value pitch + draft outreach', 'send', 'A sharp value proposition and first-draft outreach messages the founder can review, edit and send.'],
      ['rd-blockers', 'Pilot-to-order blockers', 'triangle-alert', 'We pin down what stops pilots from becoming paid orders: no budget owner, procurement hurdles, missing proof or pricing.'],
      ['rd-go-no-go', 'Go/no-go report + walkthrough call', 'file-check', 'A clear written verdict with next steps, walked through live with the founder on a call.'],
    ],
  },
  {
    id: 'gtm-sprint',
    label: 'GTM Sprint',
    group: 'offers',
    icon: 'rocket',
    tagline: '₹20–35k · 4 weeks',
    description:
      'A four-week sprint that builds the sales story and assets, runs outreach and books qualified meetings. It turns what the Diagnostic found into real pipeline.',
    minors: [
      ['gs-positioning', 'Positioning and ROI story', 'crosshair', "A crisp positioning statement and an ROI case written in the buyer's numbers, not the founder's specs."],
      ['gs-collateral', 'One-pager, deck, pilot proposal', 'presentation', 'Sales collateral designed by Shiv: a one-pager, a short deck and a paid-pilot proposal template.'],
      ['gs-prospects', '150–200 verified prospects', 'list-checks', 'A clean prospect list with verified contacts, built by the research agent and checked by Vishesh.'],
      ['gs-sequences', '2 outreach sequences', 'mails', 'Two multi-step email and LinkedIn sequences, each approved by the founder before anything is sent.'],
      ['gs-meetings', '5–10 qualified meetings', 'calendar-check', "The sprint's target outcome: meetings with buyers who have a real problem, budget and authority. A target, never a guarantee."],
      ['gs-meeting-prep', 'Meeting prep notes', 'notebook-pen', 'A one-page brief before each meeting covering the company, the person, likely objections and the ask.'],
      ['gs-weekly-report', 'Weekly report', 'chart-column', "A short weekly update on outreach sent, replies, meetings booked and what we're changing next."],
      ['gs-learnings', 'Final learnings report', 'file-text', 'What the market said, which messages worked, and a recommendation on whether to continue with a retainer.'],
    ],
  },
  {
    id: 'pipeline-retainer',
    label: 'Pipeline Retainer',
    group: 'offers',
    icon: 'repeat',
    tagline: '₹20–30k/mo + 8–10% commission',
    description:
      "An ongoing monthly engagement that keeps the pipeline full and moves deals toward paid orders. The commission ties our income to the founder's revenue.",
    minors: [
      ['pr-weekly-outreach', 'Weekly new outreach', 'megaphone', 'Fresh prospects and new outreach every week so the pipeline never goes cold.'],
      ['pr-followups-crm', 'Follow-ups + shared CRM', 'contact', 'Disciplined follow-ups, all tracked in a CRM the founder can open at any time.'],
      ['pr-proposals', 'Pilot proposals and quotes', 'signature', 'We draft pilot proposals and quotes for interested buyers; the founder approves and sends them.'],
      ['pr-monthly-review', 'Monthly pipeline review', 'chart-line', "A monthly call that walks through every open deal, conversion rates and next month's focus."],
    ],
  },
  {
    id: 'client-workspace',
    label: 'Client Workspace and Data',
    group: 'delivery',
    icon: 'database',
    tagline: 'Delivery backbone',
    description:
      "The shared space where each client's pipeline, evidence and reports live. Over time it becomes a reusable asset that makes every new client cheaper to serve.",
    minors: [
      ['cw-shared-crm', 'Shared CRM', 'kanban', 'One CRM per client, visible to the founder, tracking every prospect and deal stage.'],
      ['cw-evidence-log', 'Evidence log', 'clipboard-check', 'A running record of pilot results, testimonials and data points we can use as proof in sales conversations.'],
      ['cw-weekly-reporting', 'Weekly reporting', 'calendar-range', 'Templated weekly reports generated from the CRM, so client updates take minutes instead of hours.'],
      ['cw-buyer-database', 'Reusable buyer database (long-term moat)', 'database-zap', 'Verified buyers and contacts collected across engagements. The longer we run, the faster each new sprint starts.'],
    ],
  },
  {
    id: 'add-ons',
    label: 'Add-ons',
    group: 'offers',
    icon: 'puzzle',
    tagline: 'Optional extras',
    description:
      'Smaller paid services that bolt onto any engagement. They raise the deal size without needing a new client.',
    minors: [
      ['ao-landing-page', 'Landing page refresh', 'layout-template', "A focused rewrite and redesign of the startup's landing page around the new positioning."],
      ['ao-linkedin', 'Founder LinkedIn presence', 'user-round-check', 'Profile clean-up and a simple posting plan, so buyers who look up the founder find credibility.'],
      ['ao-grants', 'Grant and scheme research (SISFS, BIRAC)', 'landmark', 'A shortlist of government grants and schemes the startup qualifies for, with deadlines and requirements. Research only, never a promise of funding.'],
      ['ao-investor-deck', 'Investor deck + data-room prep', 'folder-lock', 'Help structuring the investor deck and organising a data room. We prepare materials but never broker paid investor introductions.'],
      ['ao-seo', 'SEO content', 'search', "Search-focused articles that explain the product's use cases to buyers who are already looking."],
    ],
  },
  {
    id: 'team',
    label: 'Team',
    group: 'team',
    icon: 'users',
    tagline: '4 people · ~1.5 hrs/day each',
    description:
      'Four IIT Kanpur students, each owning one part of the business. Time, not money, is the tightest constraint during the semester.',
    minors: [
      ['team-smeet', 'Smeet', 'briefcase', 'Leads sales, strategy and client relationships, and is the main point of contact for founders.'],
      ['team-shiv', 'Shiv', 'palette', 'Owns design: decks, one-pagers, landing pages and the visual quality of everything we ship.'],
      ['team-vishesh', 'Vishesh', 'flask-conical', 'Leads research and delivery, making sure every engagement hits its deliverables on time.'],
      ['team-priyansh', 'Priyansh', 'send-horizontal', 'Runs outreach operations: prospect lists, sequences, sending schedules and follow-up hygiene.'],
    ],
  },
  {
    id: 'customer-acquisition',
    label: 'Customer Acquisition',
    group: 'acquisition',
    icon: 'magnet',
    tagline: 'How we win clients',
    description:
      'How Hermaion Labs finds its own clients. It leans on the IIT Kanpur network and incubators rather than paid ads.',
    minors: [
      ['ca-incubators', 'Incubator partnerships (SIIC IITK)', 'handshake', 'Partnerships with incubators like SIIC IIT Kanpur, which can buy cohort programmes and refer their startups to us.'],
      ['ca-warm-intros', 'Warm intros from profs and staff', 'graduation-cap', 'Introductions to founders through professors and staff who already know the deep-tech startups on campus.'],
      ['ca-campus-visits', 'Campus visits', 'map-pin', 'Showing up in person at incubator demo days, labs and startup events to meet founders face to face.'],
      ['ca-linkedin', 'LinkedIn founder outreach', 'message-square-text', 'Direct, personal outreach to hardware founders on LinkedIn, run by Priyansh.'],
      ['ca-case-studies', 'Case studies and referrals', 'quote', 'Turning each client win into a short case study and asking happy founders for referrals.'],
    ],
  },
  {
    id: 'incubator-cohort',
    label: 'Incubator Cohort Program',
    group: 'offers',
    icon: 'graduation-cap',
    tagline: '₹1–2L per cohort',
    description:
      'A package sold to incubators that gives every startup in a cohort go-to-market support at once. One buyer, many startups, and a steady source of future Sprint clients.',
    minors: [
      ['ic-diagnostics', 'Diagnostic per startup', 'stethoscope', 'A lighter Readiness Diagnostic for each startup in the cohort, run in parallel.'],
      ['ic-workshops', '2 group workshops', 'users-round', 'Two hands-on workshops on finding buyers and turning pilots into paid orders.'],
      ['ic-sprint-lite', 'Sprint-lite for top teams', 'zap', 'A shortened GTM Sprint for the most promising startups, picked together with the incubator.'],
      ['ic-impact-report', 'Cohort impact report', 'award', 'A report showing outcomes across the cohort, which the incubator can use with its own funders.'],
    ],
  },
  {
    id: 'guardrails',
    label: 'Guardrails',
    group: 'guardrails',
    icon: 'shield-check',
    tagline: 'Non-negotiables',
    description:
      'The rules that keep the agency honest, legal and trusted. Every offer and every agent works inside them.',
    minors: [
      ['gr-approval-gate', 'Human approval gate', 'user-check', 'No message goes to anyone outside the team until a human has approved it.'],
      ['gr-no-guarantees', 'No guaranteed sales or funding', 'ban', 'We sell effort, process and expertise. We never promise revenue or investment.'],
      ['gr-no-paid-intros', 'No paid investor intros', 'scale', 'We never charge for introductions to investors, because of the legal risk.'],
      ['gr-founder-on-calls', 'Founder stays on calls', 'phone', 'The founder joins every sales call. We prepare and support, but never sell on their behalf alone.'],
      ['gr-outreach-domain', 'Separate outreach domain', 'at-sign', "Cold outreach goes out from a separate domain, so the client's main email reputation stays safe."],
    ],
  },
  {
    id: 'ai-agent-stack',
    label: 'AI Agent Stack',
    group: 'ai',
    icon: 'bot',
    tagline: 'Internal leverage',
    description:
      'The AI agents that produce first drafts of research, strategy and ops work. They let four people with 1.5 hours a day deliver like a much larger team.',
    minors: [
      ['ai-research', 'Research agent', 'telescope', 'Finds and enriches target companies, contacts and market facts, all for human review.'],
      ['ai-strategy', 'Strategy agent', 'brain', 'Drafts positioning, buyer personas and ROI stories from the research, for the team to refine.'],
      ['ai-sales-ops', 'Sales ops agent', 'bot-message-square', 'Drafts outreach sequences, follow-ups and meeting prep notes, every one queued for human approval.'],
      ['ai-marketing', 'Marketing/SEO agent', 'pen-tool', 'Produces first drafts of landing page copy, LinkedIn posts and SEO articles.'],
      ['ai-funding', 'Funding research agent', 'coins', "Scans grant and scheme databases such as SISFS and BIRAC for matches to a startup's profile."],
    ],
  },
];

const CROSS_LINKS: Array<[string, string]> = [
  ['ai-agent-stack', 'readiness-diagnostic'],
  ['ai-agent-stack', 'gtm-sprint'],
  ['ai-agent-stack', 'pipeline-retainer'],
  ['client-workspace', 'gtm-sprint'],
  ['client-workspace', 'pipeline-retainer'],
  ['customer-acquisition', 'incubator-cohort'],
  ['guardrails', 'ai-agent-stack'],
];

const UPSELL: Array<[string, string]> = [
  ['readiness-diagnostic', 'gtm-sprint'],
  ['gtm-sprint', 'pipeline-retainer'],
];

export function buildSeedGraph(): Graph {
  const nodes: FeatureNode[] = [HUB];
  const edges: FeatureEdge[] = [];
  for (const m of MAJORS) {
    nodes.push({ id: m.id, label: m.label, size: 'major', group: m.group, icon: m.icon, tagline: m.tagline, description: m.description });
    edges.push({ id: edgeId(HUB.id, m.id), source: HUB.id, target: m.id, kind: 'tree' });
  }
  for (const m of MAJORS) {
    for (const [id, label, icon, description] of m.minors) {
      nodes.push({ id, label, size: 'minor', group: m.group, icon, description, parent: m.id });
      edges.push({ id: edgeId(m.id, id), source: m.id, target: id, kind: 'tree' });
    }
  }
  for (const [s, t] of CROSS_LINKS) edges.push({ id: edgeId(s, t), source: s, target: t, kind: 'link' });
  for (const [s, t] of UPSELL) edges.push({ id: edgeId(s, t), source: s, target: t, kind: 'upsell', label: 'Upsell' });

  return withLayout({ version: 1, updatedAt: new Date().toISOString(), nodes, edges }, true);
}
