import { StateData } from './types';

export function createInitialStateData(): StateData {
  return {
    serviceIds: [],
    invalidAttemptsCount: 0,
  };
}

export function incrementInvalidAttempts(data: StateData | null | undefined): StateData {
  const current = data || createInitialStateData();
  return {
    ...current,
    invalidAttemptsCount: current.invalidAttemptsCount + 1,
  };
}

export function resetInvalidAttempts(data: StateData | null | undefined): StateData {
  const current = data || createInitialStateData();
  return {
    ...current,
    invalidAttemptsCount: 0,
  };
}
