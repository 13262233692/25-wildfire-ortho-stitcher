import { simStitcherAPI } from './simulator';
import type { StitcherAPI } from '../types/global';

export const getStitcherAPI = (): StitcherAPI => {
  if (typeof window !== 'undefined' && window.stitcherAPI && window.stitcherAPI.hasNativeModule?.()) {
    return window.stitcherAPI;
  }
  return simStitcherAPI as unknown as StitcherAPI;
};
