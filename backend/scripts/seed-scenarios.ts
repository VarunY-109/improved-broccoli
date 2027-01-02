import bcrypt from 'bcryptjs'
import crypto from 'node:crypto'
import { pool } from '../src/db'
import { initDatabase } from '../src/db'
import { seedDatabase } from '../src/store'
import type { PublicUser } from '../src/types'
import {
  createAssessment,
  createAssessmentVersion,
  createProject,
  createProjectFile,
  createSubmission,
  getAssessmentById,
  findUserByEmail,
  toPublicUser,
} from '../src/store'

type AnswerValue = string | number

interface QuestionDef {
  type: 'mcq' | 'statement'
  text: string
  options?: string[]
  values: AnswerValue[]
  rationales?: Record<number, string>
}

interface QuestionnaireDef {
  title: string
  description: string
  questions: QuestionDef[]
}

interface FileDef {
  fileName: string
  title: string
  content: string
}

interface ProjectDef {
  name: string
  description: string
  epicId: string
  files: FileDef[]
  questionnaires: QuestionnaireDef[]
}

const smeSeeds = [
  {
    name: 'Meera Iyer',
    email: 'scenario.sme1@demo.local',
    title: 'Dock operations lead',
    years: 15,
    ai: 'advanced',
    domain: 'Manufacturing',
    functionArea: 'Operations',
    region: 'APAC',
    site: 'Plant / Site A',
  },
  {
    name: 'Daniel Okafor',
    email: 'scenario.sme2@demo.local',
    title: 'Dock clerk',
    years: 3,
    ai: 'basic',
    domain: 'Manufacturing',
    functionArea: 'Engineering',
    region: 'EMEA',
    site: 'Customer Site',
  },
  {
    name: 'Sofia Alvarez',
    email: 'scenario.sme3@demo.local',
    title: 'Nurse lead — triage',
    years: 12,
    ai: 'regular',
    domain: 'Healthcare',
    functionArea: 'Operations',
    region: 'Americas',
    site: 'Head Office',
  },
  {
    name: 'Liam Chen',
    email: 'scenario.sme4@demo.local',
    title: 'Registration systems analyst',
    years: 7,
    ai: 'regular',
    domain: 'Healthcare',
    functionArea: 'IT & Systems',
    region: 'APAC',
    site: 'Remote',
  },
  {
    name: 'Priya Sharma',
    email: 'scenario.sme5@demo.local',
    title: 'KYC quality reviewer',
    years: 20,
    ai: 'advanced',
    domain: 'Financial Services',
    functionArea: 'Quality & Compliance',
    region: 'EMEA',
    site: 'Head Office',
  },
  {
    name: 'Marcus Webb',
    email: 'scenario.sme6@demo.local',
    title: 'Onboarding specialist',
    years: 5,
    ai: 'basic',
    domain: 'Financial Services',
    functionArea: 'Operations',
    region: 'Americas',
    site: 'Customer Site',
  },
  {
    name: 'Aisha Khan',
    email: 'scenario.sme7@demo.local',
    title: 'Triage nurse',
    years: 9,
    ai: 'regular',
    domain: 'Healthcare',
    functionArea: 'Operations',
    region: 'EMEA',
    site: 'Plant / Site B',
  },
  {
    name: 'Tom Becker',
    email: 'scenario.sme8@demo.local',
    title: 'Dock supervisor',
    years: 22,
    ai: 'none',
    domain: 'Manufacturing',
    functionArea: 'Operations',
    region: 'EMEA',
    site: 'Plant / Site B',
  },
] as const

const scenarioProjects: ProjectDef[] = [
  {
    name: 'Scenario · Manufacturing — Goods receiving & dock operations',
    description: 'How inbound goods are received, checked, quarantined and reconciled at the dock.',
    epicId: '2001',
    files: [
      {
        fileName: 'goods-receiving-sop.pdf',
        title: 'Goods receiving SOP',
        content:
          'Goods receiving SOP (synthetic). Trucks arrive 07:00-15:00. Receiver checks delivery note against purchase order, inspects pallets for damage, and books receipt into WMS. Exceptions are tagged red, moved to bay 4, and logged with a supplier claim. Friday cycle counts compare physical bins with WMS.',
      },
      {
        fileName: 'cycle-count-tracker.xlsx',
        title: 'Cycle count tracker',
        content:
          'Sheet: Cycle counts\nDate | Bin | Physical | WMS | Variance | Owner\n2027-01-08 | A-12 | 48 | 44 | +4 | Meera\n2027-01-08 | B-03 | 120 | 121 | -1 | Daniel\n2027-01-15 | C-07 | 30 | 30 | 0 | Tom\nSheet: Dock exceptions\nDate | Type | Supplier | Action\n2027-01-05 | Short delivery | Northwind | Partial accept + claim\n2027-01-07 | Damaged pallet | Acme Freight | Quarantine bay 4',
      },
      {
        fileName: 'dock-escalation-notes.md',
        title: 'Dock escalation notes',
        content:
          '# Dock escalation notes\n\n- Late delivery notes are common after 15:00 when the office is closed.\n- Peak hours: pallets are spot-checked unless visibly tilted.\n- Supervisor decides whether to accept partial deliveries.\n- Quarantine bay 4 fills up on Mondays.',
      },
    ],
    questionnaires: [
      {
        title: 'Scenario · Goods receiving — how the dock really works',
        description:
          'Private questionnaire for dock and operations experts. Answer from your own recent cases — there is no group consensus to match.',
        questions: [
          {
            type: 'mcq',
            text: 'When a delivery arrives during peak hours, what happens at the dock?',
            options: [
              'Full check against delivery note and PO',
              'Delivery note checked, pallets spot-checked',
              'Receipt booked and details confirmed later',
              'Delivery accepted without opening pallets',
            ],
            values: [1, 1, 2, 2, 0, 2, 1, 0],
            rationales: {
              1: 'During the morning rush we only open shrink-wrap when a pallet looks tilted.',
              7: 'We check every note against the PO, even when trucks queue.',
            },
          },
          {
            type: 'statement',
            text: 'The delivery note is checked against the purchase order before the truck leaves.',
            values: [5, 4, 3, 2, 4, 2, 4, 1],
            rationales: {
              7: 'Paper delivery notes arrive after the office closes; we book them the next morning.',
              1: 'Most drivers wait, but late loads are booked from the paperwork later.',
            },
          },
          {
            type: 'statement',
            text: 'Exceptions such as damaged pallets are logged and resolved in the same shift.',
            values: [4, 2, 3, 3, 5, 2, 3, 2],
            rationales: {
              0: 'We red-tag and log immediately, but supplier claims take days.',
              7: 'Same-day resolution only happens when the supervisor is on site.',
            },
          },
          {
            type: 'mcq',
            text: 'Where do late or missing delivery notes cause the most delay?',
            options: [
              'Inbound dock booking',
              'WMS receipt entry',
              'Supplier claim process',
              'Cycle count reconciliation',
            ],
            values: [0, 1, 1, 1, 2, 0, 2, 3],
          },
          {
            type: 'statement',
            text: 'The written goods-receiving procedure matches how the work is actually done.',
            values: [2, 3, 3, 2, 4, 2, 3, 1],
            rationales: {
              1: 'The SOP says inspect every pallet, but in practice we spot-check at peak.',
              4: 'The procedure is clear and mostly followed in my experience.',
            },
          },
          {
            type: 'statement',
            text: 'A new dock clerk can follow the documented process without asking a colleague.',
            values: [2, 4, 3, 2, 5, 2, 3, 1],
            rationales: {
              0: 'New joiners shadow someone for two weeks; the SOP misses the workarounds.',
            },
          },
          {
            type: 'mcq',
            text: 'What most often blocks a smooth goods receipt?',
            options: [
              'Late or missing paperwork',
              'Damaged or short deliveries',
              'WMS or system issues',
              'Quarantine bay space',
              'Nothing major',
            ],
            values: [0, 0, 1, 2, 0, 3, 0, 0],
          },
        ],
      },
      {
        title: 'Scenario · Dock exceptions — quarantine, claims and cycle counts',
        description:
          'How damaged deliveries, supplier claims and weekly cycle counts are handled at the dock.',
        questions: [
          {
            type: 'mcq',
            text: 'When a pallet arrives damaged, who decides whether to accept it?',
            options: [
              'Dock clerk on the spot',
              'Shift supervisor',
              'Quality team',
              'Supplier decides',
            ],
            values: [1, 0, 1, 1, 2, 0, 1, 1],
          },
          {
            type: 'statement',
            text: 'Damaged goods are moved to the quarantine bay during the same shift.',
            values: [5, 3, 4, 3, 5, 3, 4, 2],
            rationales: {
              7: 'When bay 4 is full we leave pallets on the dock until the next shift.',
            },
          },
          {
            type: 'statement',
            text: 'Supplier claims are filed within one working day.',
            values: [2, 3, 3, 2, 4, 2, 3, 2],
          },
          {
            type: 'mcq',
            text: 'How are Friday cycle-count variances investigated?',
            options: [
              'Same day with an owner',
              'Next week',
              'Only when variance is large',
              'Rarely',
            ],
            values: [0, 2, 1, 2, 0, 1, 2, 3],
          },
          {
            type: 'statement',
            text: 'The exception log is enough to reconstruct what happened without asking the dock team.',
            values: [3, 2, 2, 3, 4, 2, 2, 1],
          },
          {
            type: 'statement',
            text: 'Dock and warehouse shifts hand over open exceptions clearly.',
            values: [3, 2, 3, 2, 4, 2, 3, 1],
            rationales: {
              5: 'Handover is verbal and depends on who is on shift.',
            },
          },
        ],
      },
    ],
  },
  {
    name: 'Scenario · Healthcare — Patient intake & triage',
    description:
      'Walk-in registration, triage colour assignment and escalation to the triage nurse.',
    epicId: '3001',
    files: [
      {
        fileName: 'triage-policy-2027.pdf',
        title: 'Triage policy 2027',
        content:
          'Triage policy 2027 (synthetic). Walk-in patients are registered at the front desk before triage. The triage colour is assigned by the triage nurse using the clinic protocol. Deteriorating patients in the waiting room must be escalated to the triage nurse immediately. Insurance eligibility timeouts are registered as self-pay and corrected later.',
      },
      {
        fileName: 'staffing-roster.xlsx',
        title: 'Front-desk staffing roster',
        content:
          'Sheet: Roster\nShift | Desk staff | Triage nurse | Peak\nMorning | 3 | 1 | 08:00-11:00\nAfternoon | 2 | 1 | 13:00-15:00\nEvening | 1 | 1 | 17:00-19:00\nSheet: Wait times\nDay | Avg registration (min) | Avg triage (min)\nMon | 9 | 12\nTue | 7 | 15',
      },
      {
        fileName: 'intake-training-guide.docx',
        title: 'Patient intake training guide',
        content:
          'Patient intake training guide (synthetic). Confirm identity and insurance before the patient enters the waiting queue. Use the clinic triage protocol; do not assign colours by intuition. If insurance eligibility times out, register as self-pay and flag for billing. Log every escalation with time and outcome.',
      },
    ],
    questionnaires: [
      {
        title: 'Scenario · Patient intake — triage accuracy and handoffs',
        description:
          'For nurses and front-desk staff. Answer from your own recent shifts; your answers are private.',
        questions: [
          {
            type: 'mcq',
            text: 'When a walk-in patient arrives, who assigns the triage colour?',
            options: [
              'Triage nurse using protocol',
              'Front-desk clerk using protocol',
              'Whoever is free at the desk',
              'Patient self-reports severity',
            ],
            values: [0, 2, 0, 1, 2, 1, 0, 2],
            rationales: {
              3: 'On busy mornings the desk sets a colour just to start the queue.',
              6: 'The triage nurse assesses every walk-in before the queue.',
            },
          },
          {
            type: 'statement',
            text: 'Identity and insurance are confirmed before the patient enters the waiting queue.',
            values: [4, 3, 5, 2, 4, 2, 4, 3],
          },
          {
            type: 'statement',
            text: 'The triage protocol is followed consistently during busy mornings.',
            values: [2, 3, 3, 1, 4, 2, 2, 3],
            rationales: {
              2: 'Chest pain still gets green on busy mornings when the desk is alone.',
              3: 'Protocol is skipped whenever the queue reaches the door.',
            },
          },
          {
            type: 'mcq',
            text: 'What most often delays registration?',
            options: [
              'Insurance eligibility timeouts',
              'Missing identity documents',
              'Interpreter needed',
              'System login issues',
              'Nothing major',
            ],
            values: [0, 0, 1, 0, 2, 0, 1, 0],
          },
          {
            type: 'statement',
            text: 'Deteriorating patients in the waiting room are escalated quickly.',
            values: [4, 3, 5, 3, 4, 3, 4, 4],
          },
          {
            type: 'statement',
            text: 'Shift handover captures every unresolved registration.',
            values: [2, 3, 2, 2, 3, 1, 2, 3],
            rationales: {
              1: 'The handover sheet is only filled in when someone remembers.',
            },
          },
          {
            type: 'mcq',
            text: 'How are insurance eligibility timeouts handled?',
            options: [
              'Wait until the system recovers',
              'Register as self-pay and fix later',
              'Send to billing first',
              'Escalate to supervisor',
            ],
            values: [2, 1, 1, 1, 2, 1, 0, 1],
          },
        ],
      },
      {
        title: 'Scenario · Front-desk registration — exceptions and wait times',
        description:
          'Registration exceptions, overrides and wait-time visibility at the front desk.',
        questions: [
          {
            type: 'mcq',
            text: 'What happens when a patient cannot provide insurance details?',
            options: [
              'Register as self-pay and flag billing',
              'Hold registration until details arrive',
              'Send to billing before triage',
              'Escalate to the supervisor',
            ],
            values: [0, 1, 0, 1, 2, 0, 1, 0],
          },
          {
            type: 'statement',
            text: 'Front-desk staff can override the standard registration flow when clinically needed.',
            values: [4, 3, 4, 3, 4, 3, 4, 3],
          },
          {
            type: 'statement',
            text: 'Wait-time targets are visible to the front desk during the shift.',
            values: [2, 2, 2, 1, 3, 1, 2, 2],
          },
          {
            type: 'mcq',
            text: 'Which step consumes the most front-desk time?',
            options: [
              'Insurance verification',
              'Entering symptom notes',
              'Identity confirmation',
              'Answering phone calls',
            ],
            values: [0, 0, 1, 2, 0, 0, 2, 0],
          },
          {
            type: 'statement',
            text: 'Unresolved registrations are clearly handed over between shifts.',
            values: [2, 2, 2, 2, 3, 1, 2, 3],
          },
          {
            type: 'statement',
            text: 'Training covers the exceptions staff actually see at the desk.',
            values: [2, 3, 3, 2, 4, 2, 3, 2],
          },
        ],
      },
    ],
  },
  {
    name: 'Scenario · Financial Services — KYC onboarding & exceptions',
    description:
      'Customer documentation, sanctions screening and enhanced due diligence escalations.',
    epicId: '4001',
    files: [
      {
        fileName: 'kyc-compliance-deck.pptx',
        title: 'KYC compliance deck',
        content:
          'Slide: KYC onboarding\n- Collect identity and address documents\n- Screen against sanctions lists\n- Record analyst decision and document references\nSlide: Exceptions\n- Utility bills are slow; bank statements accepted in most regions\n- Complex ownership structures need enhanced due diligence\n- Compliance decides EDD cases within three business days',
      },
      {
        fileName: 'onboarding-checklist.md',
        title: 'KYC onboarding checklist',
        content:
          '# KYC onboarding checklist\n\n- Confirm identity document against approved list.\n- Verify address document; bank statement accepted in most regions.\n- Run sanctions screening; record reference.\n- Escalate high-risk or unclear ownership to compliance.\n- Record final decision and evidence.',
      },
      {
        fileName: 'exception-log.xlsx',
        title: 'KYC exception log',
        content:
          'Sheet: Exceptions\nDate | Case type | Issue | Outcome\n2027-01-12 | Retail | Utility bill missing | Bank statement accepted\n2027-01-14 | Corporate | Complex ownership | Escalated to compliance\n2027-01-15 | Retail | Sanctions screening timeout | Re-run, cleared',
      },
    ],
    questionnaires: [
      {
        title: 'Scenario · KYC onboarding — documentation and verification reality',
        description:
          'For KYC analysts and onboarding specialists. Answer privately from recent customer cases.',
        questions: [
          {
            type: 'mcq',
            text: 'Which document causes the most back-and-forth with new customers?',
            options: [
              'Utility bill',
              'Bank statement',
              'Government ID',
              'Employer proof of address',
              'None — documents are fine',
            ],
            values: [0, 0, 1, 2, 0, 0, 3, 0],
            rationales: {
              4: 'Utility bills are the slowest item in every region.',
              5: 'Customers send bank statements quickly; the checklist is outdated.',
            },
          },
          {
            type: 'statement',
            text: 'The approved document checklist matches what analysts actually accept.',
            values: [2, 2, 3, 2, 3, 1, 2, 2],
          },
          {
            type: 'statement',
            text: 'Sanctions screening completes within the SLA without manual re-runs.',
            values: [2, 3, 2, 2, 2, 1, 3, 3],
            rationales: {
              4: 'Complex company structures time out almost every week.',
            },
          },
          {
            type: 'mcq',
            text: 'What happens when sanctions screening times out on a complex ownership structure?',
            options: [
              'Re-run screening until it passes',
              'Escalate immediately to compliance',
              'Record a manual override',
              'Ask the customer for more documents',
            ],
            values: [0, 1, 0, 0, 2, 0, 1, 0],
          },
          {
            type: 'statement',
            text: 'Analysts can explain why a document was rejected using the recorded notes.',
            values: [4, 3, 4, 4, 5, 3, 4, 4],
          },
          {
            type: 'statement',
            text: 'Onboarding specialists and KYC analysts agree on what “verified” means.',
            values: [2, 2, 3, 2, 4, 2, 3, 2],
            rationales: {
              1: 'Specialists think verified means documents uploaded; analysts mean checked and screened.',
            },
          },
          {
            type: 'mcq',
            text: 'Where do most KYC delays come from?',
            options: [
              'Waiting for customer documents',
              'Sanctions screening timeouts',
              'Internal compliance review',
              'Incomplete address evidence',
            ],
            values: [0, 1, 0, 1, 0, 3, 0, 1],
          },
        ],
      },
      {
        title: 'Scenario · Enhanced due diligence — escalation and judgement',
        description: 'How high-risk KYC cases are escalated, decided and refreshed over time.',
        questions: [
          {
            type: 'mcq',
            text: 'When is a case escalated to compliance?',
            options: [
              'Any high-risk rating',
              'Unclear ownership structure',
              'Sanctions screening timeout',
              'Analyst is unsure',
            ],
            values: [0, 1, 0, 0, 1, 1, 0, 1],
          },
          {
            type: 'statement',
            text: 'Compliance decisions are recorded with enough evidence to audit later.',
            values: [4, 3, 4, 4, 5, 3, 4, 3],
          },
          {
            type: 'statement',
            text: 'Analysts apply the same risk rating to similar ownership structures.',
            values: [2, 2, 3, 2, 4, 2, 3, 2],
          },
          {
            type: 'mcq',
            text: 'How long does a typical enhanced due diligence decision take?',
            options: ['Same day', '1-3 business days', 'About a week', 'More than a week'],
            values: [1, 2, 1, 2, 1, 3, 2, 1],
          },
          {
            type: 'statement',
            text: 'Periodic KYC refresh is tracked reliably for existing customers.',
            values: [2, 2, 2, 1, 3, 1, 2, 2],
          },
          {
            type: 'statement',
            text: 'The enhanced due diligence checklist reflects the evidence compliance actually asks for.',
            values: [3, 3, 4, 3, 4, 2, 3, 3],
          },
        ],
      },
    ],
  },
]

function todayKey(): string {
  const now = new Date()
  return (
    now.getFullYear() +
    '-' +
    String(now.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(now.getDate()).padStart(2, '0')
  )
}

async function ensureScenarioSmes(): Promise<PublicUser[]> {
  const passwordHash = await bcrypt.hash('Sme@123', 10)
  for (const sme of smeSeeds) {
    await pool.query(
      `INSERT INTO users (id, name, email, password_hash, role, title, years_experience, ai_tool_experience,
         domain, function_area, region, site, created_at)
       VALUES ($1, $2, $3, $4, 'sme', $5, $6, $7, $8, $9, $10, $11, $12)
       ON CONFLICT (email) DO UPDATE SET
         name = EXCLUDED.name, title = EXCLUDED.title, years_experience = EXCLUDED.years_experience,
         ai_tool_experience = EXCLUDED.ai_tool_experience, domain = EXCLUDED.domain,
         function_area = EXCLUDED.function_area, region = EXCLUDED.region, site = EXCLUDED.site`,
      [
        crypto.randomUUID(),
        sme.name,
        sme.email,
        passwordHash,
        sme.title,
        sme.years,
        sme.ai,
        sme.domain,
        sme.functionArea,
        sme.region,
        sme.site,
        new Date().toISOString(),
      ],
    )
  }
  const users: PublicUser[] = []
  for (const sme of smeSeeds) {
    const stored = await findUserByEmail(sme.email)
    if (!stored) throw new Error('Failed to seed SME ' + sme.email)
    users.push(toPublicUser(stored))
  }
  return users
}

async function resetScenarioData(): Promise<void> {
  const names = scenarioProjects.map((project) => project.name)
  const existing = await pool.query<{ id: string }>(
    'SELECT id FROM projects WHERE name = ANY($1::text[])',
    [names],
  )
  for (const row of existing.rows) {
    await pool.query('DELETE FROM assessments WHERE project_id = $1', [row.id])
    await pool.query('DELETE FROM project_files WHERE project_id = $1', [row.id])
  }
  await pool.query('DELETE FROM projects WHERE name = ANY($1::text[])', [names])
}

async function seedQuestionnaire(
  projectId: string,
  projectName: string,
  fdeId: string,
  smes: PublicUser[],
  def: QuestionnaireDef,
): Promise<string> {
  const assessment = await createAssessment(
    {
      title: def.title,
      description: def.description,
      status: 'published',
      projectId,
      projectName,
      audience: null,
      questions: def.questions.map((question) => ({
        type: question.type,
        text: question.text,
        options: question.type === 'mcq' ? question.options : undefined,
        audience: null,
      })),
    },
    fdeId,
  )
  const full = await getAssessmentById(assessment.id)
  if (!full) throw new Error('Assessment missing after create')
  await createAssessmentVersion(assessment.id, 'Baseline seeded scenario', fdeId)

  const voiceSmeIndexes = new Set([5, 6, 7])
  for (const [smeIndex, sme] of smes.entries()) {
    const answers: Record<string, AnswerValue> = {}
    const rationales: Record<string, string> = {}
    for (const [questionIndex, question] of def.questions.entries()) {
      const questionRow = full.questions[questionIndex]
      if (!questionRow) continue
      const rawValue = question.values[smeIndex]
      if (question.type === 'mcq') {
        const option =
          typeof rawValue === 'number'
            ? question.options?.[rawValue]
            : typeof rawValue === 'string'
              ? rawValue
              : undefined
        answers[questionRow.id] = option ?? question.options?.[0] ?? ''
      } else {
        answers[questionRow.id] = typeof rawValue === 'number' ? rawValue : 3
      }
      const rationale = question.rationales?.[smeIndex]
      if (rationale) rationales[questionRow.id] = rationale
    }
    await createSubmission({
      assessmentId: assessment.id,
      smeId: sme.id,
      yearsExperience: sme.yearsExperience ?? 5,
      aiToolExperience: sme.aiToolExperience ?? 'basic',
      domain: sme.domain,
      functionArea: sme.functionArea,
      region: sme.region,
      site: sme.site,
      answers,
      rationales,
    })

    if (voiceSmeIndexes.has(smeIndex)) {
      const sessionId = crypto.randomUUID()
      const now = new Date().toISOString()
      const firstQuestion = full.questions[0]
      const transcript = [
        {
          role: 'assistant',
          text: 'Thanks for joining. Let’s go through the questionnaire one question at a time.',
          at: now,
        },
        {
          role: 'sme',
          text:
            sme.name.split(' ')[0] +
            ': ' +
            (rationales[firstQuestion.id] ??
              'From my recent cases, the biggest friction is not the form — it is the handover between teams.'),
          at: now,
        },
        {
          role: 'assistant',
          text: 'Understood. I have recorded that and will confirm each answer before submitting.',
          at: now,
        },
      ]
      await pool.query(
        `INSERT INTO voice_sessions
           (id, sme_id, assessment_id, title, provider, model, status, current_question_id,
            years_experience, ai_tool_experience, draft_answers_json, rationales_json, transcript_json,
            day_key, created_at, updated_at, ended_at)
         VALUES ($1, $2, $3, $4, 'gemini-live', 'scenario-seed', 'completed', NULL,
            $5, $6, $7, $8, $9, $10, $11, $12, $12)`,
        [
          sessionId,
          sme.id,
          assessment.id,
          def.title,
          sme.yearsExperience ?? 5,
          sme.aiToolExperience ?? 'basic',
          JSON.stringify(answers),
          JSON.stringify(rationales),
          JSON.stringify(transcript),
          todayKey(),
          now,
          now,
        ],
      )
      // Add a post-debate perspective note for the first statement question.
      const statementIndex = def.questions.findIndex((question) => question.type === 'statement')
      const statementQuestion = full.questions[statementIndex]
      if (statementQuestion) {
        const initial = answers[statementQuestion.id]
        const post =
          typeof initial === 'number'
            ? Math.max(1, Math.min(5, initial + (smeIndex === 7 ? 1 : -1)))
            : initial
        await pool.query(
          `INSERT INTO voice_perspectives
             (id, assessment_id, question_id, session_id, sme_id, initial_value_json, post_value_json,
              counterpoint, response_summary, stance, conditions, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
           ON CONFLICT (session_id, question_id) DO NOTHING`,
          [
            crypto.randomUUID(),
            assessment.id,
            statementQuestion.id,
            sessionId,
            sme.id,
            JSON.stringify(initial),
            JSON.stringify(post),
            'Another expert described a workaround that skips this step during peak periods.',
            'The SME confirmed the workaround exists but said it is used only when the queue is long.',
            smeIndex === 7 ? 'held' : 'adjusted',
            'When volume is high and no supervisor is on the floor.',
            now,
          ],
        )
      }
    }
  }
  return assessment.id
}

async function main(): Promise<void> {
  const force = process.argv.includes('--reset')
  await initDatabase()
  await seedDatabase()
  const fdeStored = await findUserByEmail('fde@demo.local')
  if (!fdeStored) throw new Error('Demo FDE missing')
  const fde = toPublicUser(fdeStored)

  if (force) {
    await resetScenarioData()
  } else {
    const existing = await pool.query('SELECT id FROM projects WHERE name = ANY($1::text[])', [
      scenarioProjects.map((project) => project.name),
    ])
    if (existing.rows.length > 0) {
      console.log('Scenario data already present. Re-run with --reset to recreate.')
      await pool.end()
      return
    }
  }

  const smes = await ensureScenarioSmes()
  for (const def of scenarioProjects) {
    const project = await createProject({ name: def.name, description: def.description }, fde.id)
    await pool.query('UPDATE projects SET ado_epic_id = $2 WHERE id = $1', [project.id, def.epicId])
    for (const file of def.files) {
      await createProjectFile(project.id, file, fde.id)
    }
    for (const questionnaire of def.questionnaires) {
      const assessmentId = await seedQuestionnaire(
        project.id,
        project.name,
        fde.id,
        smes,
        questionnaire,
      )
      console.log('Seeded', questionnaire.title, '→', assessmentId)
    }
    console.log('Seeded project', project.name)
  }
  await pool.end()
  console.log('Scenario seed complete.')
}

main().catch(async (error) => {
  console.error(error)
  await pool.end().catch(() => undefined)
  process.exit(1)
})
