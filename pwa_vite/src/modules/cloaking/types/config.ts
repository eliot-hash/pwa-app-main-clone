export interface CloackConfigData {
  id: string;
  name: string;
  segments: CloackSegmentData[];
}

export interface CloackSegmentData {
  name: string;
  geo: string;
}
