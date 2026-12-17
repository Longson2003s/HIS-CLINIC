import { NationalGatewayClient } from './national-gateway.client';
import { officialEyeIcd10 } from '../../../prisma/data/official-icd10-eye';

describe('ICD-10 H00-H59 Catalog & Eye-Side Diagnosis Formatting', () => {
  it('contains all 307 official WHO/BYT ICD-10 H00-H59 codes plus T15 ocular foreign body codes with no duplicates', () => {
    const codes = officialEyeIcd10.map((x) => x.code);
    const uniqueCodes = new Set(codes);
    expect(uniqueCodes.size).toBe(codes.length);

    const hCodes = codes.filter((c) => /^H[0-5]\d(\.\d)?\*?$/.test(c));
    const manifestationCodes = hCodes.filter((c) => c.endsWith('*'));
    expect(hCodes.length).toBe(307);
    expect(manifestationCodes.length).toBe(39);
    expect(uniqueCodes.has('H00')).toBe(true);
    expect(uniqueCodes.has('H00.0')).toBe(true);
    expect(uniqueCodes.has('H03.0*')).toBe(true);
    expect(uniqueCodes.has('H28.0*')).toBe(true);
    expect(uniqueCodes.has('H36.0*')).toBe(true);
    expect(uniqueCodes.has('H52.1')).toBe(true);
    expect(uniqueCodes.has('H59.9')).toBe(true);
    expect(uniqueCodes.has('T15.0')).toBe(true);
    expect(uniqueCodes.has('T15.1')).toBe(true);
  });

  it('formats eye_side (OD, OS, OU) into ten_chan_doan without altering ma_chan_doan or duplicating existing labels', () => {
    const client = new NationalGatewayClient();
    const payload = client.buildSubmitPayload({
      clinicConfig: {
        maCskcb: '79EYE',
        apiEndpoint: 'https://donthuocquocgia.vn/api/v1',
        clinicToken: 'enc',
      },
      doctor: {
        fullName: 'BS. Nguyễn Thanh Thoại',
        maLienThongBacSi: '79EYEBS0001',
        doctorToken: 'enc',
      },
      patient: {
        patientCode: 'BN001',
        fullName: 'Nguyễn Văn A',
        dob: new Date('1990-01-01T00:00:00Z'),
        gender: 'MALE',
        phone: '0909000111',
      },
      prescription: {
        nationalPrescriptionCode: '79EYE0000001-c',
        prescriptionType: 'c',
        icd10Codes: [
          { code: 'H25.9', name: 'Đục thể thủy tinh tuổi già, không đặc hiệu', is_primary: true, eye_side: 'OD' },
          { code: 'H52.1', name: 'Cận thị', is_primary: false, eye_side: 'OS' },
          { code: 'H04.1', name: 'Hội chứng khô mắt', is_primary: false, eye_side: 'OU' },
          { code: 'H10.1', name: 'Viêm kết mạc dị ứng cấp mắt phải', is_primary: false, eye_side: 'OD' },
        ],
        guardianInfo: null,
        createdAt: new Date('2026-12-12T10:00:00Z'),
        items: [],
      },
    });

    const chanDoan = payload.chan_doan as { ma_chan_doan: string; ten_chan_doan: string; ket_luan: string }[];
    expect(chanDoan).toEqual([
      {
        ma_chan_doan: 'H25.9',
        ten_chan_doan: 'Đục thể thủy tinh tuổi già, không đặc hiệu (Mắt phải)',
        ket_luan: 'Bệnh chính',
      },
      {
        ma_chan_doan: 'H52.1',
        ten_chan_doan: 'Cận thị (Mắt trái)',
        ket_luan: 'Bệnh kèm theo',
      },
      {
        ma_chan_doan: 'H04.1',
        ten_chan_doan: 'Hội chứng khô mắt (2 mắt)',
        ket_luan: 'Bệnh kèm theo',
      },
      {
        ma_chan_doan: 'H10.1',
        ten_chan_doan: 'Viêm kết mạc dị ứng cấp mắt phải',
        ket_luan: 'Bệnh kèm theo',
      },
    ]);
  });
});
