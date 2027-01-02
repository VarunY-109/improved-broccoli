import ExcelJS from 'exceljs'
import JSZip from 'jszip'
import PDFDocument from 'pdfkit'
import { config } from '../config'
import { extractAttachmentText } from './extractText'
import type { AdoTreeNode, StoryDesign } from './types'

// Synthetic ADO data for the pilot. Used whenever ADO_* env vars are not
// configured, so the full Epic -> Feature -> Story flow can be developed
// and tested before a real organisation/project/PAT exists.

interface DemoWorkItem {
  id: string
  workItemType: 'Epic' | 'Feature' | 'User Story'
  title: string
  state: string
  parentId: string | null
  descriptionText?: string
  acceptanceCriteriaText?: string
  comments?: { author: string; text: string; createdAt: string }[]
  attachmentFileNames?: string[]
}

const demoItems: DemoWorkItem[] = [
  {
    id: '1001',
    workItemType: 'Epic',
    title: 'Automation discovery — new joiner IT onboarding',
    state: 'Active',
    parentId: null,
  },
  {
    id: '1002',
    workItemType: 'Feature',
    title: 'Laptop provisioning',
    state: 'Active',
    parentId: '1001',
  },
  {
    id: '1003',
    workItemType: 'Feature',
    title: 'Accounts, access and software',
    state: 'New',
    parentId: '1001',
  },
  {
    id: '1004',
    workItemType: 'User Story',
    title: 'Provision a standard laptop for a new joiner',
    state: 'Active',
    parentId: '1002',
    descriptionText:
      'When a new joiner starts, IT operations prepares their standard laptop before day one: confirm the request, order or pick hardware, configure the standard image and security policies, record the asset, and ship or hand over the device with sign-in instructions.',
    acceptanceCriteriaText:
      'Given a confirmed joiner record, when provisioning completes, then the asset is recorded against the joiner, sign-in works with the standard policy, and tracking shows no manual spreadsheet step.',
    comments: [
      {
        author: 'Priya Nair (12 yrs)',
        text: 'In practice warehouse joiners get tablets first, not laptops — laptops are only for HQ roles now. The request form still says laptop for everyone.',
        createdAt: '2026-12-10',
      },
      {
        author: 'Rohan Verma (4 yrs)',
        text: 'Most delays are not hardware. Approvals sit unanswered for days and I chase managers on chat; the spreadsheet exists because the tracker does not show who is waiting on whom.',
        createdAt: '2026-12-11',
      },
    ],
    attachmentFileNames: [
      'provisioning-checklist.xlsx',
      'onboarding-flow.pptx',
      'provisioning-notes.md',
      'provisioning-sop.pdf',
    ],
  },
  {
    id: '1005',
    workItemType: 'User Story',
    title: 'Replace a broken or lost laptop',
    state: 'New',
    parentId: '1002',
    descriptionText:
      'A joiner or employee reports a broken or lost laptop. IT confirms the device, arranges a replacement, wipes the old asset where possible, and records the swap.',
    acceptanceCriteriaText:
      'Given a reported broken device, when a replacement is issued, then the old asset status, data-wipe outcome and replacement asset are all recorded.',
    comments: [],
    attachmentFileNames: ['replacement-notes.md'],
  },
  {
    id: '1006',
    workItemType: 'User Story',
    title: 'Create accounts and assign licences',
    state: 'Active',
    parentId: '1003',
    descriptionText:
      'After hardware is ready, accounts are created and licences assigned according to the joiner role template. Access exceptions are approved by the hiring manager.',
    acceptanceCriteriaText:
      'Given an approved joiner role template, when accounts are created, then only templated licences are assigned and any exception carries a manager approval.',
    comments: [
      {
        author: 'Priya Nair (12 yrs)',
        text: 'Finance templates changed last quarter; the access matrix attachment is the current version, the wiki page is stale.',
        createdAt: '2026-12-09',
      },
    ],
    attachmentFileNames: ['user-access-matrix.csv'],
  },
  // --- Scenario epics for the Dashboard seed data ---
  {
    id: '2001',
    workItemType: 'Epic',
    title: 'Goods receiving and dock operations',
    state: 'Active',
    parentId: null,
  },
  {
    id: '2002',
    workItemType: 'Feature',
    title: 'Dock intake and verification',
    state: 'Active',
    parentId: '2001',
  },
  {
    id: '2003',
    workItemType: 'Feature',
    title: 'Exceptions and cycle counts',
    state: 'New',
    parentId: '2001',
  },
  {
    id: '2004',
    workItemType: 'User Story',
    title: 'Receive inbound goods against the delivery note',
    state: 'Active',
    parentId: '2002',
    descriptionText:
      'When a truck arrives at the inward dock, the receiver checks the delivery note against the purchase order, inspects pallets for damage, and books the receipt into the WMS before the driver leaves.',
    acceptanceCriteriaText:
      'Given a delivery at the dock, when the receiver completes intake, then the delivery note, PO, pallet condition and WMS receipt are recorded the same shift.',
    comments: [
      {
        author: 'Dock supervisor (15 yrs)',
        text: 'Paper delivery notes still arrive after 15:00 when the office is closed; we book them the next morning and the WMS dates are wrong.',
        createdAt: '2027-01-08',
      },
      {
        author: 'Dock clerk (3 yrs)',
        text: 'The SOP says inspect every pallet, but during peak hours we only open shrink-wrap when the pallet looks tilted.',
        createdAt: '2027-01-09',
      },
    ],
    attachmentFileNames: ['goods-receiving-notes.md', 'dock-exception-log.csv'],
  },
  {
    id: '2005',
    workItemType: 'User Story',
    title: 'Quarantine damaged or short deliveries',
    state: 'Active',
    parentId: '2003',
    descriptionText:
      'Short deliveries and damaged pallets are tagged red, moved to bay 4, and recorded in the exception log. The shift supervisor decides whether to accept a partial delivery or reject it.',
    acceptanceCriteriaText:
      'Given a damaged or short delivery, when it is quarantined, then the bay, red tag and supplier claim are logged and the supervisor decision is recorded the same day.',
    comments: [],
    attachmentFileNames: ['dock-exception-log.csv'],
  },
  {
    id: '2006',
    workItemType: 'User Story',
    title: 'Run weekly cycle counts and reconcile stock',
    state: 'New',
    parentId: '2003',
    descriptionText:
      'Every Friday the dock team counts selected bins, compares the physical count to the WMS balance, and investigates differences above tolerance.',
    acceptanceCriteriaText:
      'Given a scheduled cycle count, when counts are submitted, then variances above tolerance have an owner and a reconciliation note.',
    comments: [],
    attachmentFileNames: ['goods-receiving-notes.md'],
  },
  {
    id: '3001',
    workItemType: 'Epic',
    title: 'Patient intake and triage operations',
    state: 'Active',
    parentId: null,
  },
  {
    id: '3002',
    workItemType: 'Feature',
    title: 'Front-desk registration and triage',
    state: 'Active',
    parentId: '3001',
  },
  {
    id: '3003',
    workItemType: 'Feature',
    title: 'Escalation and handoff',
    state: 'New',
    parentId: '3001',
  },
  {
    id: '3004',
    workItemType: 'User Story',
    title: 'Register and triage walk-in patients',
    state: 'Active',
    parentId: '3002',
    descriptionText:
      'When a patient arrives without an appointment, front-desk staff confirm identity and insurance, record symptoms in the intake form, and assign a triage colour using the clinic protocol.',
    acceptanceCriteriaText:
      'Given a walk-in patient, when registration completes, then identity, insurance, symptom notes and triage colour are recorded before the patient enters the waiting queue.',
    comments: [
      {
        author: 'Nurse lead (12 yrs)',
        text: 'The triage colour is often set by whoever is on desk, not by the protocol; chest pain still gets green on busy mornings.',
        createdAt: '2027-01-12',
      },
      {
        author: 'Registration clerk (4 yrs)',
        text: 'Insurance eligibility times out two or three times a shift, so we register people as self-pay and fix it later.',
        createdAt: '2027-01-12',
      },
    ],
    attachmentFileNames: ['triage-intake-notes.md', 'patient-flow.csv'],
  },
  {
    id: '3005',
    workItemType: 'User Story',
    title: 'Escalate deteriorating patients to the triage nurse',
    state: 'Active',
    parentId: '3003',
    descriptionText:
      'If a waiting patient reports worsening symptoms, the front desk alerts the triage nurse and records the time and outcome of the escalation.',
    acceptanceCriteriaText:
      'Given a reported deterioration, when the desk escalates, then the triage nurse acknowledges within the target time and the outcome is logged.',
    comments: [],
    attachmentFileNames: ['triage-intake-notes.md'],
  },
  {
    id: '3006',
    workItemType: 'User Story',
    title: 'Hand over unresolved registrations between shifts',
    state: 'New',
    parentId: '3003',
    descriptionText:
      'Unresolved insurance or identity queries are handed to the next shift using a written handover sheet and a verbal briefing at the desk.',
    acceptanceCriteriaText:
      'Given an unresolved registration at shift end, when handover completes, then the next shift sees the outstanding item and who owns it.',
    comments: [],
    attachmentFileNames: ['patient-flow.csv'],
  },
  {
    id: '4001',
    workItemType: 'Epic',
    title: 'KYC onboarding and exception handling',
    state: 'Active',
    parentId: null,
  },
  {
    id: '4002',
    workItemType: 'Feature',
    title: 'Customer documentation and verification',
    state: 'Active',
    parentId: '4001',
  },
  {
    id: '4003',
    workItemType: 'Feature',
    title: 'Enhanced due diligence and escalation',
    state: 'New',
    parentId: '4001',
  },
  {
    id: '4004',
    workItemType: 'User Story',
    title: 'Collect and verify KYC documents for new customers',
    state: 'Active',
    parentId: '4002',
    descriptionText:
      'During onboarding an analyst collects identity and address documents, checks them against the approved list, screens the customer against sanctions lists, and records the verification outcome.',
    acceptanceCriteriaText:
      'Given a new customer application, when KYC completes, then identity, address, sanctions screening and analyst decision are recorded with the document references.',
    comments: [
      {
        author: 'KYC analyst (14 yrs)',
        text: 'Utility bills are the slowest item; we accept bank statements from most regions but the checklist still says utility bill only.',
        createdAt: '2027-01-15',
      },
      {
        author: 'Onboarding specialist (2 yrs)',
        text: 'Sanctions screening times out on complex company structures; I re-run it and hope it passes before the SLA clock runs out.',
        createdAt: '2027-01-16',
      },
    ],
    attachmentFileNames: ['kyc-onboarding-notes.md', 'edd-checklist.md'],
  },
  {
    id: '4005',
    workItemType: 'User Story',
    title: 'Escalate enhanced due diligence cases to compliance',
    state: 'Active',
    parentId: '4003',
    descriptionText:
      'High-risk customers or unclear ownership structures are escalated to the compliance team with a written rationale and the evidence gathered so far.',
    acceptanceCriteriaText:
      'Given a high-risk case, when it is escalated, then compliance receives the rationale, evidence and risk rating, and the decision is recorded.',
    comments: [],
    attachmentFileNames: ['edd-checklist.md'],
  },
  {
    id: '4006',
    workItemType: 'User Story',
    title: 'Track periodic KYC refresh for existing customers',
    state: 'New',
    parentId: '4003',
    descriptionText:
      'Existing customers are re-screened on a periodic schedule based on risk tier; overdue refreshes appear on the analyst work queue.',
    acceptanceCriteriaText:
      'Given a customer risk tier, when the refresh date passes, then the customer appears on the queue and the refresh outcome is recorded.',
    comments: [],
    attachmentFileNames: ['kyc-onboarding-notes.md'],
  },
]

const bufferCache = new Map<string, Promise<Buffer>>()

function cachedBuffer(key: string, producer: () => Promise<Buffer>): Promise<Buffer> {
  const existing = bufferCache.get(key)
  if (existing) return existing
  const created = producer()
  bufferCache.set(key, created)
  return created
}

function textBuffer(text: string): Buffer {
  return Buffer.from(text, 'utf8')
}

async function createXlsxBuffer(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('Provisioning checklist')
  sheet.addRows([
    ['Step', 'Action', 'Owner', 'Typical delay'],
    ['1', 'Confirm joiner record and role', 'IT ops', 'Approvals waiting on manager'],
    ['2', 'Pick or order hardware', 'IT ops', 'Stock-outs for specialist models'],
    ['3', 'Apply standard image and policies', 'IT ops', 'Rarely delayed'],
    ['4', 'Record asset and ship device', 'IT ops', 'Courier depends on site'],
  ])
  const matrix = workbook.addWorksheet('Role templates')
  matrix.addRows([
    ['Role', 'Device', 'Licences'],
    ['Warehouse', 'Tablet first, laptop on request', 'Core only'],
    ['HQ staff', 'Standard laptop', 'Core + department apps'],
    ['Engineer', 'High-spec laptop', 'Core + engineering suite'],
  ])
  return Buffer.from(await workbook.xlsx.writeBuffer())
}

function xmlEscape(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

async function createPptxBuffer(): Promise<Buffer> {
  const zip = new JSZip()
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/><Override PartName="/ppt/slides/slide2.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/></Types>',
  )
  const slide = (title: string, bullets: string[]) => {
    const paragraphs = [title, ...bullets]
      .map((text) => '<a:p><a:r><a:t>' + xmlEscape(text) + '</a:t></a:r></a:p>')
      .join('')
    return (
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree>' +
      paragraphs +
      '</p:spTree></p:cSld></p:sld>'
    )
  }
  zip.file(
    'ppt/slides/slide1.xml',
    slide('New joiner onboarding flow', [
      'Request confirmed by manager',
      'Hardware picked or ordered',
      'Standard image applied',
      'Asset recorded and device shipped',
    ]),
  )
  zip.file(
    'ppt/slides/slide2.xml',
    slide('Known pain points', [
      'Approval waits are invisible in current tooling',
      'Personal spreadsheets track pending requests',
      'Warehouse joiners need tablets first',
    ]),
  )
  return zip.generateAsync({ type: 'nodebuffer' })
}

async function createPdfBuffer(): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4' })
    const chunks: Buffer[] = []
    doc.on('data', (chunk: Buffer) => chunks.push(chunk))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)
    doc.fontSize(18).text('Provisioning SOP (synthetic demo)')
    doc.moveDown()
    doc.fontSize(12)
    doc.text('1. Confirm the joiner record and start date.')
    doc.text('2. Select hardware from the role template; order if out of stock.')
    doc.text('3. Apply the standard image and security policies.')
    doc.text('4. Record the asset against the joiner and arrange handover.')
    doc.text('Exceptions: manager approval is required for non-standard licences.')
    doc.end()
  })
}

function demoAttachmentBuffer(fileName: string): Promise<Buffer> {
  return cachedBuffer(fileName, async () => {
    if (fileName === 'provisioning-checklist.xlsx') return createXlsxBuffer()
    if (fileName === 'onboarding-flow.pptx') return createPptxBuffer()
    if (fileName === 'provisioning-sop.pdf') return createPdfBuffer()
    if (fileName === 'provisioning-notes.md') {
      return textBuffer(
        [
          '# Provisioning notes (synthetic)',
          '',
          '- The personal tracking spreadsheet is updated daily by hand.',
          '- Warehouse hires receive tablets first; laptops on request.',
          '- Specialist software needs manager approval before provisioning.',
          '- Courier timing depends on site; HQ handover is same-day.',
        ].join('\n'),
      )
    }
    if (fileName === 'replacement-notes.md') {
      return textBuffer(
        '# Replacement notes\n\n- Lost devices are wiped remotely once reported.\n- Broken screens are usually swapped same week.\n',
      )
    }
    if (fileName === 'user-access-matrix.csv') {
      return textBuffer(
        'Role,Device,Licences\nWarehouse,Tablet first,Core\nHQ staff,Standard laptop,Core + department apps\nEngineer,High-spec laptop,Core + engineering suite\n',
      )
    }
    if (fileName === 'goods-receiving-notes.md') {
      return textBuffer(
        [
          '# Goods receiving notes (synthetic)',
          '',
          '- Inbound trucks arrive 07:00-15:00; late loads are booked next morning.',
          '- Delivery note is checked against the PO; pallets inspected for damage.',
          '- Exceptions go to bay 4 with a red tag and supplier claim.',
          '- Friday cycle counts compare physical bins with WMS balances.',
        ].join('\n'),
      )
    }
    if (fileName === 'dock-exception-log.csv') {
      return textBuffer(
        'Date,Type,Supplier,Action,Owner\n2027-01-05,Short delivery,Northwind,Partial accept + claim,Dock supervisor\n2027-01-07,Damaged pallet,Acme Freight,Quarantine bay 4,Dock clerk\n',
      )
    }
    if (fileName === 'triage-intake-notes.md') {
      return textBuffer(
        [
          '# Patient intake notes (synthetic)',
          '',
          '- Walk-ins are registered at the front desk before triage.',
          '- Triage colour follows the clinic protocol, assessed by the triage nurse.',
          '- Insurance eligibility timeouts are registered as self-pay then corrected.',
          '- Deteriorating patients are escalated to the triage nurse immediately.',
        ].join('\n'),
      )
    }
    if (fileName === 'patient-flow.csv') {
      return textBuffer(
        'Step,Owner,Target,Common delay\nRegistration,Front desk,5 min,Insurance eligibility timeout\nTriage,Triage nurse,10 min,Desk assigns colour without nurse\nQueue review,Nurse lead,15 min,Handover gaps at shift change\n',
      )
    }
    if (fileName === 'kyc-onboarding-notes.md') {
      return textBuffer(
        [
          '# KYC onboarding notes (synthetic)',
          '',
          '- Identity and address documents are checked against the approved list.',
          '- Sanctions screening runs for every customer; complex ownership is re-run.',
          '- Utility bills are slow; bank statements are accepted in most regions.',
          '- Enhanced due diligence goes to compliance with rationale and evidence.',
        ].join('\n'),
      )
    }
    if (fileName === 'edd-checklist.md') {
      return textBuffer(
        [
          '# Enhanced due diligence checklist (synthetic)',
          '',
          '- Record ownership structure and ultimate beneficial owners.',
          '- Attach source of funds evidence and screening results.',
          '- Compliance decides within three business days; record the decision.',
        ].join('\n'),
      )
    }
    return textBuffer('Synthetic demo attachment: ' + fileName)
  })
}

export function getDemoHierarchy(): AdoTreeNode[] {
  const nodes = new Map<string, AdoTreeNode>()
  for (const item of demoItems) {
    nodes.set(item.id, {
      id: item.id,
      workItemType: item.workItemType,
      title: item.title,
      state: item.state,
      parentId: item.parentId,
      children: [],
    })
  }
  const roots: AdoTreeNode[] = []
  for (const item of demoItems) {
    const node = nodes.get(item.id)
    if (!node) continue
    if (item.parentId && nodes.has(item.parentId)) nodes.get(item.parentId)?.children.push(node)
    else roots.push(node)
  }
  return roots
}

export async function getDemoStoryDesign(id: string): Promise<StoryDesign | null> {
  const story = demoItems.find((item) => item.id === id && item.workItemType === 'User Story')
  if (!story) return null
  const parent = story.parentId ? demoItems.find((item) => item.id === story.parentId) : undefined
  const grandparent = parent?.parentId
    ? demoItems.find((item) => item.id === parent.parentId)
    : undefined

  const attachments = await Promise.all(
    (story.attachmentFileNames ?? []).map(async (fileName) => {
      const buffer = await demoAttachmentBuffer(fileName)
      const extracted = await extractAttachmentText(buffer, fileName, config.ado.attachmentMaxChars)
      return {
        id: 'demo-' + fileName,
        fileName,
        sizeBytes: buffer.length,
        extractedText: extracted.text,
        truncated: extracted.truncated,
        ...(extracted.note ? { note: extracted.note } : {}),
      }
    }),
  )

  return {
    source: 'demo',
    id: story.id,
    title: story.title,
    workItemType: story.workItemType,
    state: story.state,
    epicTitle: grandparent?.title ?? null,
    featureTitle: parent?.title ?? null,
    descriptionText: story.descriptionText ?? '',
    acceptanceCriteriaText: story.acceptanceCriteriaText ?? '',
    comments: story.comments ?? [],
    attachments,
  }
}
