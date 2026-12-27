export type FdeTab = 'questionnaires' | 'create' | 'import'

export interface AttachedStory {
  id: string
  title: string
  source: 'demo' | 'ado'
}

export interface AttachedMeeting {
  id: string
  title: string
  source: 'demo' | 'graph'
}

export interface AttachedMarkdown {
  fileName: string
  title: string
}
