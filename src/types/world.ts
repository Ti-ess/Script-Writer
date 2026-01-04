export interface Character {
  id: string;
  name: string;
  age?: string; // string to allow for "unknown" or "ancient"
  height?: string;
  description: string;
  descriptionMarkdownPath?: string;
  motivations: string[];
  background: string;
  backgroundMarkdownPath?: string;
  abilities: string[];
  weaknesses: string[];
  imagePath?: string;
}

export interface Lore {
  id: string;
  title: string;
  summary: string;
  summaryMarkdownPath?: string;
  detailedInformation: string;
  detailedInformationMarkdownPath?: string;
  imagePath?: string;
}
