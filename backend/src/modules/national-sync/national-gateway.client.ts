import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';
import { decryptSecret } from '../../common/utils/crypto.util';

export interface NationalGatewayCallResult {
  success: boolean;
  httpStatus: number;
  responsePayload: Record<string, unknown>;
  errorMessage?: string;
}

export interface NationalPrescriptionPayloadInput {
  clinicConfig: {
    maCskcb: string;
    apiEndpoint: string;
    clinicToken: string;
  };
  doctor: {
    fullName: string;
    maLienThongBacSi: string;
    doctorToken: string;
  };
  patient: {
    patientCode: string;
    fullName: string;
    dob: Date;
    gender: string;
    phone: string;
    cccd?: string | null;
    address?: string | null;
    healthInsuranceNo?: string | null;
  };
  prescription: {
    nationalPrescriptionCode: string;
    prescriptionType: string;
    icd10Codes: unknown;
    guardianInfo: unknown;
    patientWeightKg?: unknown;
    advice?: string | null;
    followUpDate?: Date | null;
    createdAt: Date;
    items: {
      nationalDrugCode: string;
      medicineName: string;
      unit: string;
      quantity: unknown;
      usageInstruction: string;
    }[];
  };
}

@Injectable()
export class NationalGatewayClient {
  private readonly logger = new Logger(NationalGatewayClient.name);

  private isMockMode(): boolean {
    return (process.env.NATIONAL_RX_MOCK_MODE ?? 'true').toLowerCase() !== 'false';
  }

  /**
   * Chuẩn hóa JSON Request Payload đúng cấu trúc Thông tư 27/2021/TT-BYT (donthuocquocgia.vn)
   */
  buildSubmitPayload(input: NationalPrescriptionPayloadInput): Record<string, unknown> {
    const { clinicConfig, doctor, patient, prescription } = input;
    const dobFormatted = patient.dob.toISOString().slice(0, 10).split('-').reverse().join('/');
    const genderCode = patient.gender === 'MALE' ? 2 : patient.gender === 'FEMALE' ? 3 : 1;

    const icdList = Array.isArray(prescription.icd10Codes)
      ? (prescription.icd10Codes as {
          code: string;
          name: string;
          is_primary?: boolean;
          eye_side?: string | null;
        }[])
      : [];

    const formatDiagnosisNameWithEyeSide = (name: string, eyeSide?: string | null) => {
      const trimmed = name.trim();
      const side = eyeSide?.trim().toUpperCase();
      const sideLabel =
        side === 'OD' ? 'Mắt phải' : side === 'OS' ? 'Mắt trái' : side === 'OU' ? '2 mắt' : '';
      if (!sideLabel) return trimmed;
      const lower = trimmed.toLowerCase();
      if (
        (side === 'OD' && (lower.includes('mắt phải') || /\b(mp|od)\b/i.test(trimmed))) ||
        (side === 'OS' && (lower.includes('mắt trái') || /\b(mt|os)\b/i.test(trimmed))) ||
        (side === 'OU' && (lower.includes('2 mắt') || lower.includes('hai mắt') || /\bou\b/i.test(trimmed)))
      ) {
        return trimmed;
      }
      return `${trimmed} (${sideLabel})`;
    };

    const guardian =
      prescription.guardianInfo && typeof prescription.guardianInfo === 'object'
        ? (prescription.guardianInfo as { full_name?: string; cccd?: string; phone?: string })
        : null;

    return {
      loai_don_thuoc: prescription.prescriptionType, // 'c' | 'h' | 'n'
      ma_don_thuoc: prescription.nationalPrescriptionCode, // 14 ký tự BYT
      ma_lien_thong_co_so_kham_chua_benh: clinicConfig.maCskcb,
      ma_lien_thong_bac_si: doctor.maLienThongBacSi,
      ho_ten_benh_nhan: patient.fullName,
      ngay_sinh_benh_nhan: dobFormatted,
      ma_dinh_danh_y_te: patient.patientCode,
      ma_dinh_danh_cong_dan: patient.cccd || '',
      so_the_bao_hiem_y_te: patient.healthInsuranceNo || '',
      can_nang: prescription.patientWeightKg ? Number(prescription.patientWeightKg) : null,
      gioi_tinh: genderCode,
      dia_chi: patient.address || '',
      so_dien_thoai_nguoi_kham_benh: patient.phone,
      thong_tin_nguoi_giam_ho: guardian
        ? {
            ho_ten_nguoi_giam_ho: guardian.full_name || '',
            so_cmnd_cccd: guardian.cccd || '',
            so_dien_thoai: guardian.phone || '',
          }
        : null,
      chan_doan: icdList.map((icd) => ({
        ma_chan_doan: icd.code,
        ten_chan_doan: formatDiagnosisNameWithEyeSide(icd.name, icd.eye_side),
        ket_luan: icd.is_primary ? 'Bệnh chính' : 'Bệnh kèm theo',
      })),
      thong_tin_don_thuoc: prescription.items.map((item) => ({
        ma_thuoc: item.nationalDrugCode,
        biet_duoc: item.medicineName,
        ten_thuoc: item.medicineName,
        so_luong: Number(item.quantity),
        don_vi_tinh: item.unit,
        cach_dung: item.usageInstruction,
      })),
      loi_dan: prescription.advice || '',
      ngay_tai_kham: prescription.followUpDate
        ? prescription.followUpDate.toISOString().slice(0, 10)
        : null,
      ngay_gio_ke_don: prescription.createdAt.toISOString(),
    };
  }

  async submitPrescription(
    input: NationalPrescriptionPayloadInput,
    requestPayload: Record<string, unknown>,
  ): Promise<NationalGatewayCallResult> {
    const endpoint = `${input.clinicConfig.apiEndpoint.replace(/\/$/, '')}/gui-don-thuoc`;

    // Decrypt AES-256-GCM credentials right before dispatch
    let decryptedDoctorToken = '';
    try {
      decryptedDoctorToken = decryptSecret(input.doctor.doctorToken);
      decryptSecret(input.clinicConfig.clinicToken);
    } catch (err) {
      return {
        success: false,
        httpStatus: 500,
        responsePayload: { error: 'TOKEN_DECRYPT_ERROR' },
        errorMessage: `Không thể giải mã token liên thông BYT: ${err instanceof Error ? err.message : String(err)}`,
      };
    }

    if (this.isMockMode()) {
      // Allow deterministic retry simulation in dev/QA when advice contains [SIMULATE_FAIL]
      const shouldSimulateFail = (input.prescription.advice || '').includes('[SIMULATE_FAIL]');
      if (shouldSimulateFail) {
        this.logger.warn(
          `[MOCK BYT] Simulating network timeout for ${input.prescription.nationalPrescriptionCode}`,
        );
        return {
          success: false,
          httpStatus: 504,
          responsePayload: {
            mock: true,
            code: 'GATEWAY_TIMEOUT',
            message: 'Mô phỏng lỗi timeout từ donthuocquocgia.vn để kiểm thử Retry Backoff',
          },
          errorMessage: 'Simulated timeout from donthuocquocgia.vn (HTTP 504)',
        };
      }

      this.logger.log(
        `[MOCK BYT] Successfully synced ${input.prescription.nationalPrescriptionCode} to ${endpoint}`,
      );
      return {
        success: true,
        httpStatus: 200,
        responsePayload: {
          mock: true,
          status: 'SUCCESS',
          ma_don_thuoc: input.prescription.nationalPrescriptionCode,
          checksum: `BYT-${Date.now()}`,
          received_at: new Date().toISOString(),
          message: 'Tiếp nhận đơn thuốc điện tử thành công (Mock donthuocquocgia.vn)',
        },
      };
    }

    // Live HTTP call to donthuocquocgia.vn
    try {
      const response = await axios.post(endpoint, requestPayload, {
        timeout: 10_000,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${decryptedDoctorToken}`,
        },
      });
      return {
        success: response.status >= 200 && response.status < 300,
        httpStatus: response.status,
        responsePayload:
          typeof response.data === 'object' && response.data !== null
            ? (response.data as Record<string, unknown>)
            : { raw: String(response.data) },
      };
    } catch (error: unknown) {
      if (axios.isAxiosError(error)) {
        const status = error.response?.status ?? 503;
        return {
          success: false,
          httpStatus: status,
          responsePayload:
            (error.response?.data as Record<string, unknown>) || { error: error.message },
          errorMessage: `Lỗi gọi cổng BYT (HTTP ${status}): ${error.message}`,
        };
      }
      return {
        success: false,
        httpStatus: 500,
        responsePayload: { error: String(error) },
        errorMessage: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /**
   * Gọi API Hủy đơn thuốc đã liên thông trên donthuocquocgia.vn (bắt buộc trước khi sửa/tạo đơn mới)
   */
  async cancelPrescription(params: {
    apiEndpoint: string;
    maCskcb: string;
    doctorTokenEncrypted: string;
    nationalPrescriptionCode: string;
    reason: string;
  }): Promise<NationalGatewayCallResult> {
    const endpoint = `${params.apiEndpoint.replace(/\/$/, '')}/huy-don-thuoc`;
    const cancelPayload = {
      ma_don_thuoc: params.nationalPrescriptionCode,
      ma_lien_thong_co_so_kham_chua_benh: params.maCskcb,
      ly_do_huy: params.reason,
      thoi_gian_huy: new Date().toISOString(),
    };

    let decryptedDoctorToken = '';
    try {
      decryptedDoctorToken = decryptSecret(params.doctorTokenEncrypted);
    } catch (err) {
      return {
        success: false,
        httpStatus: 500,
        responsePayload: { error: 'TOKEN_DECRYPT_ERROR' },
        errorMessage: `Không thể giải mã doctor_token khi hủy đơn: ${err instanceof Error ? err.message : String(err)}`,
      };
    }

    if (this.isMockMode()) {
      this.logger.log(`[MOCK BYT] Cancelled prescription ${params.nationalPrescriptionCode}`);
      return {
        success: true,
        httpStatus: 200,
        responsePayload: {
          mock: true,
          status: 'CANCELLED',
          ma_don_thuoc: params.nationalPrescriptionCode,
          cancelled_at: new Date().toISOString(),
          message: 'Đã hủy đơn thuốc trên Cổng đơn thuốc quốc gia (Mock)',
        },
      };
    }

    try {
      const response = await axios.post(endpoint, cancelPayload, {
        timeout: 10_000,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${decryptedDoctorToken}`,
        },
      });
      return {
        success: response.status >= 200 && response.status < 300,
        httpStatus: response.status,
        responsePayload:
          typeof response.data === 'object' && response.data !== null
            ? (response.data as Record<string, unknown>)
            : { raw: String(response.data) },
      };
    } catch (error: unknown) {
      if (axios.isAxiosError(error)) {
        const status = error.response?.status ?? 503;
        return {
          success: false,
          httpStatus: status,
          responsePayload:
            (error.response?.data as Record<string, unknown>) || { error: error.message },
          errorMessage: `Hủy đơn trên cổng BYT thất bại (HTTP ${status}): ${error.message}`,
        };
      }
      return {
        success: false,
        httpStatus: 500,
        responsePayload: { error: String(error) },
        errorMessage: error instanceof Error ? error.message : String(error),
      };
    }
  }
}
