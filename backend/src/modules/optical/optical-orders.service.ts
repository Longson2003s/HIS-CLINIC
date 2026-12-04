import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OpticalOrderStatus, OpticalProductCategory, VisitStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogService } from '../../common/services/audit-log.service';
import { formatDateCompact, getLocalDateOnly } from '../../common/utils/date.util';
import {
  CreateOpticalPrescriptionDto,
  UpdateOpticalOrderStatusDto,
  UpdateOpticalPrescriptionDto,
} from './dto/optical-prescription.dto';
import {
  calculateSphericalEquivalent,
  checkLensRangeCompatibility,
  isQuarterDiopterStep,
  normalizeOpticalPower,
  parseOpticalPower,
} from './optical-power.util';

@Injectable()
export class OpticalOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  private validateOpticalPowers(dto: {
    odSph?: string;
    odCyl?: string;
    odAxis?: number | null;
    odAdd?: string;
    osSph?: string;
    osCyl?: string;
    osAxis?: number | null;
    osAdd?: string;
  }) {
    const checkField = (label: string, raw?: string, allowPlano = false) => {
      if (!raw || !raw.trim()) return null;
      const trimmed = raw.trim();
      if (allowPlano && /^(plano|pl)$/i.test(trimmed)) return 'plano';
      const num = parseOpticalPower(trimmed);
      if (num === null) {
        throw new BadRequestException(`${label} không hợp lệ ("${raw}"). Ví dụ hợp lệ: +3.50, -0.50 hoặc plano`);
      }
      if (!isQuarterDiopterStep(num)) {
        throw new BadRequestException(`${label} (${num}) phải là bội số của 0.25D (VD: 0.25, 0.50, 0.75)`);
      }
      return normalizeOpticalPower(trimmed, { allowPlano });
    };

    const odSph = checkField('Độ Cầu Mắt Phải (OD)', dto.odSph, true);
    const odCyl = checkField('Độ Trụ Mắt Phải (OD)', dto.odCyl, false);
    const odAdd = checkField('Độ ADD Mắt Phải (OD)', dto.odAdd, false);
    const osSph = checkField('Độ Cầu Mắt Trái (OS)', dto.osSph, true);
    const osCyl = checkField('Độ Trụ Mắt Trái (OS)', dto.osCyl, false);
    const osAdd = checkField('Độ ADD Mắt Trái (OS)', dto.osAdd, false);

    const odCylNum = parseOpticalPower(odCyl);
    if (odCylNum && Math.abs(odCylNum) > 0 && (dto.odAxis === undefined || dto.odAxis === null)) {
      throw new BadRequestException('Mắt Phải (MP) có độ Trụ (CYL) nên bắt buộc nhập Trục (0–180°)');
    }
    const osCylNum = parseOpticalPower(osCyl);
    if (osCylNum && Math.abs(osCylNum) > 0 && (dto.osAxis === undefined || dto.osAxis === null)) {
      throw new BadRequestException('Mắt Trái (MT) có độ Trụ (CYL) nên bắt buộc nhập Trục (0–180°)');
    }

    return { odSph, odCyl, odAdd, osSph, osCyl, osAdd };
  }

  private async resolveProductSelection(params: {
    lensProductId?: string | null;
    lensQuantity?: number;
    frameProductId?: string | null;
    assemblyFee?: number;
    odSph?: string | null;
    odCyl?: string | null;
    osSph?: string | null;
    osCyl?: string | null;
  }) {
    const [lensProduct, frameProduct] = await Promise.all([
      params.lensProductId
        ? this.prisma.opticalProduct.findUnique({
            where: { id: params.lensProductId },
            include: { brand: { select: { name: true } } },
          })
        : Promise.resolve(null),
      params.frameProductId
        ? this.prisma.opticalProduct.findUnique({
            where: { id: params.frameProductId },
            include: { brand: { select: { name: true } } },
          })
        : Promise.resolve(null),
    ]);

    if (params.lensProductId && (!lensProduct || !lensProduct.isActive)) {
      throw new NotFoundException('Tròng kính đã chọn không tồn tại hoặc đã ngừng kinh doanh');
    }
    if (
      lensProduct &&
      lensProduct.category !== OpticalProductCategory.LENS &&
      lensProduct.category !== OpticalProductCategory.CONTACT_LENS
    ) {
      throw new BadRequestException(`Sản phẩm "${lensProduct.name}" không thuộc nhóm Tròng kính`);
    }

    if (params.frameProductId && (!frameProduct || !frameProduct.isActive)) {
      throw new NotFoundException('Gọng kính đã chọn không tồn tại hoặc đã ngừng kinh doanh');
    }
    if (frameProduct && frameProduct.category !== OpticalProductCategory.FRAME) {
      throw new BadRequestException(`Sản phẩm "${frameProduct.name}" không thuộc nhóm Gọng kính`);
    }

    const compatibility = lensProduct
      ? checkLensRangeCompatibility(lensProduct, {
          odSph: params.odSph,
          odCyl: params.odCyl,
          osSph: params.osSph,
          osCyl: params.osCyl,
        })
      : { compatible: true, warnings: [] };

    const lensQuantity = lensProduct ? params.lensQuantity ?? 1 : 0;
    const lensUnitPrice = lensProduct ? Number(lensProduct.sellPrice) : 0;
    const frameUnitPrice = frameProduct ? Number(frameProduct.sellPrice) : 0;
    const assemblyFee = Number(params.assemblyFee ?? 0);
    const totalAmount = lensUnitPrice * lensQuantity + frameUnitPrice + assemblyFee;

    return {
      lensProduct,
      frameProduct,
      lensQuantity: lensProduct ? lensQuantity : 1,
      lensUnitPrice,
      frameUnitPrice,
      assemblyFee,
      totalAmount,
      compatibility,
    };
  }

  async createOpticalPrescription(
    dto: CreateOpticalPrescriptionDto,
    actorId: string,
    actorDoctorId?: string | null,
    ip?: string,
  ) {
    const visit = await this.prisma.visit.findUnique({
      where: { id: dto.visitId },
      include: { patient: true, doctor: true },
    });
    if (!visit) throw new NotFoundException('Không tìm thấy lượt khám');
    if (visit.status === VisitStatus.CANCELLED) {
      throw new BadRequestException('Không thể tạo đơn kính cho lượt khám đã hủy');
    }

    const resolvedDoctorId = dto.doctorId || actorDoctorId || visit.doctorId;
    let doctorId = resolvedDoctorId;
    if (!doctorId) {
      const fallbackDoc = await this.prisma.doctor.findFirst({ where: { isActive: true } });
      if (!fallbackDoc) throw new BadRequestException('Không xác định được Bác sĩ kê đơn kính');
      doctorId = fallbackDoc.id;
    }

    const normalized = this.validateOpticalPowers(dto);
    const resolved = await this.resolveProductSelection({
      lensProductId: dto.lensProductId,
      lensQuantity: dto.lensQuantity,
      frameProductId: dto.frameProductId,
      assemblyFee: dto.assemblyFee,
      odSph: normalized.odSph,
      odCyl: normalized.odCyl,
      osSph: normalized.osSph,
      osCyl: normalized.osCyl,
    });

    const requestedStatus =
      dto.status === OpticalOrderStatus.ORDERED
        ? OpticalOrderStatus.ORDERED
        : OpticalOrderStatus.PRESCRIBED;

    if (requestedStatus === OpticalOrderStatus.ORDERED && resolved.totalAmount <= 0) {
      throw new BadRequestException(
        'Vui lòng chọn ít nhất 1 Tròng kính, Gọng kính hoặc Công lắp ráp trước khi chuyển Thu ngân / Quầy Kính',
      );
    }

    const compactDate = formatDateCompact(getLocalDateOnly());
    const count = await this.prisma.opticalPrescription.count();
    const code = `DK${compactDate}-${String(count + 1).padStart(4, '0')}`;

    const created = await this.prisma.opticalPrescription.create({
      data: {
        code,
        visitId: visit.id,
        patientId: visit.patientId,
        doctorId,
        odSph: normalized.odSph,
        odCyl: normalized.odCyl,
        odAxis: dto.odAxis ?? null,
        odAdd: normalized.odAdd,
        odVa: dto.odVa?.trim() || null,
        osSph: normalized.osSph,
        osCyl: normalized.osCyl,
        osAxis: dto.osAxis ?? null,
        osAdd: normalized.osAdd,
        osVa: dto.osVa?.trim() || null,
        pdFar: dto.pdFar?.trim() || null,
        pdNear: dto.pdNear?.trim() || null,
        recommendedLensTypes: dto.recommendedLensTypes ?? [],
        renewalTargets: dto.renewalTargets ?? [],
        lensProductId: resolved.lensProduct?.id ?? null,
        lensProductName: resolved.lensProduct
          ? `[${resolved.lensProduct.brand.name}] ${resolved.lensProduct.name}`
          : null,
        lensQuantity: resolved.lensQuantity,
        lensUnitPrice: resolved.lensUnitPrice,
        frameProductId: resolved.frameProduct?.id ?? null,
        frameProductName: resolved.frameProduct
          ? `[${resolved.frameProduct.brand.name}] ${resolved.frameProduct.name}`
          : null,
        frameUnitPrice: resolved.frameUnitPrice,
        assemblyFee: resolved.assemblyFee,
        totalAmount: resolved.totalAmount,
        advice: dto.advice?.trim() || null,
        labNotes: dto.labNotes?.trim() || null,
        status: requestedStatus,
      },
      include: {
        patient: { select: { id: true, patientCode: true, fullName: true, phone: true } },
        doctor: { select: { id: true, fullName: true, specialty: true } },
        lensProduct: { select: { id: true, sku: true, name: true, stockQuantity: true } },
        frameProduct: { select: { id: true, sku: true, name: true, stockQuantity: true } },
      },
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'OPTICAL_PRESCRIPTION_CREATE',
      entityType: 'OpticalPrescription',
      entityId: created.id,
      newValues: {
        code: created.code,
        status: created.status,
        totalAmount: Number(created.totalAmount),
      },
      ipAddress: ip,
    });

    return {
      ...created,
      odSe: calculateSphericalEquivalent(created.odSph, created.odCyl),
      osSe: calculateSphericalEquivalent(created.osSph, created.osCyl),
      compatibilityWarnings: resolved.compatibility.warnings,
    };
  }

  async listOpticalPrescriptions(params?: {
    date?: string;
    status?: OpticalOrderStatus;
    isPaid?: boolean;
    patientId?: string;
    search?: string;
    limit?: number;
  }) {
    const q = params?.search?.trim();
    const dateFilter = params?.date
      ? {
          gte: new Date(`${params.date.slice(0, 10)}T00:00:00+07:00`),
          lt: new Date(new Date(`${params.date.slice(0, 10)}T00:00:00+07:00`).getTime() + 86400_000),
        }
      : undefined;

    return this.prisma.opticalPrescription.findMany({
      where: {
        ...(params?.status ? { status: params.status } : {}),
        ...(params?.isPaid !== undefined ? { isPaid: params.isPaid } : {}),
        ...(params?.patientId ? { patientId: params.patientId } : {}),
        ...(dateFilter ? { createdAt: dateFilter } : {}),
        ...(q
          ? {
              OR: [
                { code: { contains: q, mode: 'insensitive' } },
                { patient: { fullName: { contains: q, mode: 'insensitive' } } },
                { patient: { phone: { contains: q, mode: 'insensitive' } } },
                { patient: { patientCode: { contains: q, mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      include: {
        patient: {
          select: {
            id: true,
            patientCode: true,
            fullName: true,
            phone: true,
            dob: true,
            gender: true,
          },
        },
        doctor: { select: { id: true, fullName: true } },
        visit: { select: { id: true, visitCode: true, finalIcd10Codes: true } },
        lensProduct: { select: { id: true, sku: true, name: true, stockQuantity: true } },
        frameProduct: { select: { id: true, sku: true, name: true, stockQuantity: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(params?.limit ?? 100, 300),
    });
  }

  async getOpticalPrescriptionDetail(id: string) {
    const [rx, clinic] = await Promise.all([
      this.prisma.opticalPrescription.findUnique({
        where: { id },
        include: {
          patient: true,
          doctor: {
            select: {
              id: true,
              fullName: true,
              specialty: true,
              licenseNumber: true,
              maLienThongBacSi: true,
            },
          },
          visit: {
            include: {
              eyeExam: true,
            },
          },
          lensProduct: {
            include: { brand: { select: { id: true, code: true, name: true } } },
          },
          frameProduct: {
            include: { brand: { select: { id: true, code: true, name: true } } },
          },
        },
      }),
      this.prisma.clinicConfig.findFirst({
        where: { isActive: true },
        select: {
          maCskcb: true,
          clinicName: true,
          healthDepartment: true,
          address: true,
          phone: true,
          secondaryPhone: true,
          website: true,
          workingHours: true,
          printFormTemplates: true,
        },
      }),
    ]);

    if (!rx) throw new NotFoundException('Không tìm thấy đơn kính');

    return {
      ...rx,
      clinic,
      odSe: calculateSphericalEquivalent(rx.odSph, rx.odCyl),
      osSe: calculateSphericalEquivalent(rx.osSph, rx.osCyl),
    };
  }

  async updateOpticalPrescription(
    id: string,
    dto: UpdateOpticalPrescriptionDto,
    actorId: string,
    ip?: string,
  ) {
    const existing = await this.prisma.opticalPrescription.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Không tìm thấy đơn kính');
    if (existing.isPaid) {
      throw new BadRequestException('Đơn kính đã thanh toán, không thể chỉnh sửa sản phẩm/giá');
    }
    if (existing.status === OpticalOrderStatus.CANCELLED) {
      throw new BadRequestException('Đơn kính đã hủy');
    }

    const normalized = this.validateOpticalPowers({
      odSph: dto.odSph !== undefined ? dto.odSph : existing.odSph ?? undefined,
      odCyl: dto.odCyl !== undefined ? dto.odCyl : existing.odCyl ?? undefined,
      odAxis: dto.odAxis !== undefined ? dto.odAxis : existing.odAxis,
      odAdd: dto.odAdd !== undefined ? dto.odAdd : existing.odAdd ?? undefined,
      osSph: dto.osSph !== undefined ? dto.osSph : existing.osSph ?? undefined,
      osCyl: dto.osCyl !== undefined ? dto.osCyl : existing.osCyl ?? undefined,
      osAxis: dto.osAxis !== undefined ? dto.osAxis : existing.osAxis,
      osAdd: dto.osAdd !== undefined ? dto.osAdd : existing.osAdd ?? undefined,
    });

    const lensProductId =
      dto.lensProductId !== undefined ? dto.lensProductId : existing.lensProductId;
    const frameProductId =
      dto.frameProductId !== undefined ? dto.frameProductId : existing.frameProductId;
    const lensQuantity = dto.lensQuantity ?? existing.lensQuantity;
    const assemblyFee = dto.assemblyFee ?? Number(existing.assemblyFee);

    const resolved = await this.resolveProductSelection({
      lensProductId,
      lensQuantity,
      frameProductId,
      assemblyFee,
      odSph: normalized.odSph,
      odCyl: normalized.odCyl,
      osSph: normalized.osSph,
      osCyl: normalized.osCyl,
    });

    const updated = await this.prisma.opticalPrescription.update({
      where: { id },
      data: {
        odSph: normalized.odSph,
        odCyl: normalized.odCyl,
        odAxis: dto.odAxis !== undefined ? dto.odAxis : existing.odAxis,
        odAdd: normalized.odAdd,
        ...(dto.odVa !== undefined ? { odVa: dto.odVa?.trim() || null } : {}),
        osSph: normalized.osSph,
        osCyl: normalized.osCyl,
        osAxis: dto.osAxis !== undefined ? dto.osAxis : existing.osAxis,
        osAdd: normalized.osAdd,
        ...(dto.osVa !== undefined ? { osVa: dto.osVa?.trim() || null } : {}),
        ...(dto.pdFar !== undefined ? { pdFar: dto.pdFar?.trim() || null } : {}),
        ...(dto.pdNear !== undefined ? { pdNear: dto.pdNear?.trim() || null } : {}),
        ...(dto.recommendedLensTypes !== undefined
          ? { recommendedLensTypes: dto.recommendedLensTypes }
          : {}),
        ...(dto.renewalTargets !== undefined ? { renewalTargets: dto.renewalTargets } : {}),
        lensProductId: resolved.lensProduct?.id ?? null,
        lensProductName: resolved.lensProduct
          ? `[${resolved.lensProduct.brand.name}] ${resolved.lensProduct.name}`
          : null,
        lensQuantity: resolved.lensQuantity,
        lensUnitPrice: resolved.lensUnitPrice,
        frameProductId: resolved.frameProduct?.id ?? null,
        frameProductName: resolved.frameProduct
          ? `[${resolved.frameProduct.brand.name}] ${resolved.frameProduct.name}`
          : null,
        frameUnitPrice: resolved.frameUnitPrice,
        assemblyFee: resolved.assemblyFee,
        totalAmount: resolved.totalAmount,
        ...(dto.advice !== undefined ? { advice: dto.advice?.trim() || null } : {}),
        ...(dto.labNotes !== undefined ? { labNotes: dto.labNotes?.trim() || null } : {}),
      },
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'OPTICAL_PRESCRIPTION_UPDATE',
      entityType: 'OpticalPrescription',
      entityId: id,
      newValues: { totalAmount: Number(updated.totalAmount) },
      ipAddress: ip,
    });

    return {
      ...updated,
      compatibilityWarnings: resolved.compatibility.warnings,
    };
  }

  async updateOrderStatus(
    id: string,
    dto: UpdateOpticalOrderStatusDto,
    actorId: string,
    ip?: string,
  ) {
    const existing = await this.prisma.opticalPrescription.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Không tìm thấy đơn kính');

    if (
      dto.status === OpticalOrderStatus.ORDERED &&
      Number(existing.totalAmount) <= 0
    ) {
      throw new BadRequestException(
        'Vui lòng chọn Tròng kính / Gọng kính trước khi chuyển sang trạng thái Chờ thu tiền (ORDERED)',
      );
    }

    if (
      (dto.status === OpticalOrderStatus.IN_LAB ||
        dto.status === OpticalOrderStatus.READY ||
        dto.status === OpticalOrderStatus.DELIVERED) &&
      !existing.isPaid
    ) {
      throw new BadRequestException(
        'Đơn kính chưa được thanh toán tại Thu ngân. Vui lòng thu tiền trước khi mài lắp / giao kính!',
      );
    }

    if (dto.status === OpticalOrderStatus.CANCELLED && existing.isPaid) {
      throw new BadRequestException(
        'Đơn kính đã thanh toán. Vui lòng thực hiện hủy phiếu thu tại phân hệ Thu ngân (có ADMIN duyệt).',
      );
    }

    const updated = await this.prisma.opticalPrescription.update({
      where: { id },
      data: {
        status: dto.status,
        ...(dto.labNotes !== undefined ? { labNotes: dto.labNotes.trim() || null } : {}),
        ...(dto.status === OpticalOrderStatus.DELIVERED ? { deliveredAt: new Date() } : {}),
      },
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'OPTICAL_ORDER_STATUS_CHANGE',
      entityType: 'OpticalPrescription',
      entityId: id,
      oldValues: { status: existing.status },
      newValues: { status: updated.status },
      ipAddress: ip,
    });

    return updated;
  }
}
