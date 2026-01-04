export type LineType =
  | 'dialogue'
  | 'narration'
  | 'action'
  | 'note'
  | 'control'
  | 'page'
  | 'choice'
  | 'fade'
  | 'changeBGM'
  | 'checkFlag'
  | 'changeParty'
  | 'goToMap'
  | 'custom';

export interface BaseLine {
  id: string;
  type: LineType;
  label?: string;
  content?: string;
  metadata?: Record<string, any>;
}

export interface DialogueLine extends BaseLine {
  type: 'dialogue';
  content: string;
  speaker?: string;
  voice?: string;
  focus?: 'left' | 'right' | 'center';
  unfocus?: string[];
}

export interface ChoiceOption {
  text: string;
  next: string;
  requireType?: 'checkFlag' | 'checkItemInventory' | 'checkStat' | 'checkDayOfWeek' | 'checkDoom';
  requires?: string;
  requiredValue?: boolean | number | string;
  requiredAmount?: number;
  requiredRange?: 'greaterThan' | 'lessThan' | 'equalTo' | 'notEqualTo';
  actor?: string;
  stat?: string;
}

export interface ChoiceLine extends BaseLine {
  type: 'choice';
  choices: ChoiceOption[];
}

export interface FadeLine extends BaseLine {
  type: 'fade';
  direction: 'in' | 'out';
  time: number;
  next?: string;
}

export interface PageLine extends BaseLine {
  type: 'page';
  resource: string;
  next?: string;
}

export interface ChangeBGMLine extends BaseLine {
  type: 'changeBGM';
  resource: string;
  next?: string;
}

export interface CheckFlagLine extends BaseLine {
  type: 'checkFlag';
  flag: string;
  nextTrue: string;
  nextFalse: string;
}

export interface ChangePartyLine extends BaseLine {
  type: 'changeParty';
  changeType: 'add' | 'remove';
  actor: string;
  next?: string | { wasSuccessful?: string; wasUnsuccessful?: string };
}

export interface GoToMapLine extends BaseLine {
  type: 'goToMap';
  mapName: string;
  position: [number, number, number];
  next?: string;
}

export interface SimpleLine extends BaseLine {
  type: 'narration' | 'action' | 'note' | 'control' | 'custom';
  content: string;
}

export type Line =
  | DialogueLine
  | ChoiceLine
  | FadeLine
  | PageLine
  | ChangeBGMLine
  | CheckFlagLine
  | ChangePartyLine
  | GoToMapLine
  | SimpleLine;

export interface Beat {
  id: string;
  title: string;
  description?: string;
  lines: string[];
  next?: string | string[];
}

export interface Scene {
  id: string;
  title: string;
  description?: string;
  beats: string[];
  rootBeatId?: string;
  entryBeats?: string[];
}

export interface Episode {
  id: string;
  title: string;
  synopsis?: string;
  scenes: string[];
}

export interface ScriptProject {
  episodes: Episode[];
}
