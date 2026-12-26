export interface TestProps {
  onDone: (o: Outcome) => void; /** Called when the person has to cover the other eye. */ onEye?: (eye: 'od' | 'os') => void;
  /** Guided check: test this eye alone and hand over its value instead of saving a pair. */ only?: 'od' | 'os'; onOne?: (value: any) => void;
  /** Guided check: the distance is fixed, and a screen that is already measured is not measured again. */ auto?: boolean;
}
/** `refer` picks the wording; the test itself has already saved its result. */
export interface Outcome { verdict: string; refer: boolean; extra?: string }
