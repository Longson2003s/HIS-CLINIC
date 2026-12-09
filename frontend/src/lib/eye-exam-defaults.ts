import { EyeRefractionBlock, SlitLampExam } from '@/types/his.types';

export function createEmptyRefractionBlock(): EyeRefractionBlock {
  return {
    od: {
      vaUncorrected: '',
      vaPinhole: '',
      sph: '',
      cyl: '',
      axis: '',
      vaCorrected: '',
      add: '',
    },
    os: {
      vaUncorrected: '',
      vaPinhole: '',
      sph: '',
      cyl: '',
      axis: '',
      vaCorrected: '',
      add: '',
    },
    pdFar: '',
    pdNear: '',
  };
}

export function createEmptySlitLamp(): SlitLampExam {
  return {
    od: {},
    os: {},
  };
}
