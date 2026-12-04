import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { PrismaService } from "./prisma.service";
import { ModerationStatus, WorkSchedule } from "@prisma/client";
import { AuthenticatedRequest, JwtAuthGuard } from "./jwt-auth.guard";
import { INDUSTRY_CATALOG } from "./industry-catalog";

function mapSchedule(schedule?: string): WorkSchedule {
  if (!schedule) return WorkSchedule.FULL_TIME;
  switch (schedule.toLowerCase()) {
    case "rotational":
    case "вахта":
    case "вахтовый":
      return WorkSchedule.ROTATIONAL;
    case "shift":
    case "сменный":
      return WorkSchedule.SHIFT;
    case "remote":
    case "удаленная":
    case "удаленка":
      return WorkSchedule.REMOTE;
    case "parttime":
    case "part_time":
    case "частичная":
      return WorkSchedule.PART_TIME;
    case "fulltime":
    case "full_time":
    default:
      return WorkSchedule.FULL_TIME;
  }
}

function formatVacancy(v: any) {
  return {
    id: v.id,
    title: v.title,
    company: v.company?.name || "Компания",
    companyDescription: v.company?.description || "",
    city: v.city,
    industry: v.industry?.slug || "oil",
    salary: v.salary || (v.salaryFrom ? `${v.salaryFrom.toLocaleString()} ₸` : "По договоренности"),
    salaryFrom: v.salaryFrom,
    salaryTo: v.salaryTo,
    schedule: v.schedule ? v.schedule.toLowerCase() : "fulltime",
    experience: v.experience || "Без опыта",
    description: v.description,
    responsibilities: v.responsibilities || [],
    requirements: v.requirements || [],
    conditions: v.conditions || [],
    contacts: {
      name: v.contactName || "",
      phone: v.contactPhone || "",
      email: v.contactEmail || "",
    },
    moderationStatus: v.moderationStatus,
    moderationComment: v.moderationComment,
    isActive: v.isActive,
    publishedAt: v.publishedAt?.toISOString?.() || v.publishedAt,
    createdAt: v.createdAt?.toISOString?.() || v.createdAt,
  };
}

@Controller()
export class VacancyController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("vacancies")
  async getPublicVacancies(
    @Query("q") q?: string,
    @Query("city") city?: string,
    @Query("industry") industry?: string,
    @Query("schedule") schedule?: string
  ) {
    try {
      const where: any = {
        moderationStatus: ModerationStatus.APPROVED,
        isActive: true,
      };

      if (city && city !== "all") {
        where.city = { equals: city, mode: "insensitive" };
      }

      if (industry && industry !== "all") {
        where.industry = { slug: industry };
      }

      if (q && q.trim()) {
        const queryText = q.trim();
        where.OR = [
          { title: { contains: queryText, mode: "insensitive" } },
          { description: { contains: queryText, mode: "insensitive" } },
          { company: { name: { contains: queryText, mode: "insensitive" } } },
        ];
      }

      const list = await this.prisma.vacancy.findMany({
        where,
        include: { company: true, industry: true },
        orderBy: { publishedAt: "desc" },
      });

      return list.map(formatVacancy);
    } catch (e) {
      console.error("Failed to fetch public vacancies from DB:", e);
      return [];
    }
  }

  @Get("vacancies/:id")
  async getVacancyById(@Param("id") id: string) {
    try {
      const vacancy = await this.prisma.vacancy.findUnique({
        where: { id },
        include: { company: true, industry: true },
      });
      if (
        !vacancy ||
        vacancy.moderationStatus !== ModerationStatus.APPROVED ||
        !vacancy.isActive
      ) {
        throw new NotFoundException("Вакансия не найдена");
      }
      return formatVacancy(vacancy);
    } catch (e) {
      throw new NotFoundException("Вакансия не найдена");
    }
  }

  @Post("vacancies")
  @UseGuards(JwtAuthGuard)
  async createVacancy(@Body() body: any, @Req() req: AuthenticatedRequest) {
    try {
      if (req.user.role !== "EMPLOYER" && req.user.role !== "ADMIN") {
        throw new ForbiddenException("Создавать вакансии могут только работодатели");
      }

      // 1. Resolve Industry
      const industrySlug =
        typeof body.industry === "string" && body.industry.trim()
          ? body.industry.trim()
          : "oil";
      const industryData = INDUSTRY_CATALOG.find(
        (candidate) => candidate.slug === industrySlug,
      );
      if (!industryData) {
        throw new BadRequestException("Выберите корректную сферу деятельности");
      }
      const industry = await this.prisma.industry.upsert({
        where: { slug: industrySlug },
        update: {
          nameRu: industryData.nameRu,
          nameKk: industryData.nameKk,
        },
        create: industryData,
      });

      // 2. Resolve Company
      const companyName = body.company?.trim();
      if (!companyName) throw new BadRequestException("Укажите название компании");
      const company = await this.prisma.company.upsert({
        where: { ownerId: req.user.id },
        create: {
          name: companyName,
          city: body.city || "aktau",
          description: body.companyDescription || "",
          ownerId: req.user.id,
        },
        update: {
          name: companyName,
          city: body.city || "aktau",
          description: body.companyDescription || "",
        },
      });

      if (!company || !industry) {
        throw new BadRequestException("Не удалось определить компанию или сферу деятельности");
      }

      const moderationStatus = req.user.role === "ADMIN" && body.moderationStatus === "APPROVED"
        ? ModerationStatus.APPROVED
        : ModerationStatus.PENDING;

      const newVacancy = await this.prisma.vacancy.create({
        data: {
          title: body.title || "Новая вакансия",
          description: body.description || "",
          companyId: company.id,
          industryId: industry.id,
          city: body.city || "aktau",
          salary: body.salary || null,
          salaryFrom: body.salaryFrom ? Number(body.salaryFrom) : null,
          salaryTo: body.salaryTo ? Number(body.salaryTo) : null,
          schedule: mapSchedule(body.schedule),
          experience: body.experience || "Без опыта",
          responsibilities: Array.isArray(body.responsibilities) ? body.responsibilities : [],
          requirements: Array.isArray(body.requirements) ? body.requirements : [],
          conditions: Array.isArray(body.conditions) ? body.conditions : [],
          contactName: body.contacts?.name || body.contactName || null,
          contactPhone: body.contacts?.phone || body.contactPhone || null,
          contactEmail: body.contacts?.email || body.contactEmail || null,
          moderationStatus,
          isActive: moderationStatus === ModerationStatus.APPROVED,
        },
        include: { company: true, industry: true },
      });

      return formatVacancy(newVacancy);
    } catch (e: any) {
      if (e instanceof ForbiddenException || e instanceof BadRequestException) throw e;
      console.error("Error creating vacancy:", e);
      throw new BadRequestException(e.message || "Ошибка при сохранении вакансии в БД");
    }
  }

  @Get("employer-vacancies")
  @UseGuards(JwtAuthGuard)
  async getEmployerVacancies(@Req() req: AuthenticatedRequest) {
    if (req.user.role !== "EMPLOYER" && req.user.role !== "ADMIN") {
      throw new ForbiddenException("Доступ только для работодателей");
    }

    const vacancies = await this.prisma.vacancy.findMany({
      where: { company: { ownerId: req.user.id } },
      include: { company: true, industry: true },
      orderBy: { createdAt: "desc" },
    });
    return vacancies.map(formatVacancy);
  }

  @Get("admin/vacancies")
  @UseGuards(JwtAuthGuard)
  async getAdminVacancies(@Req() req: AuthenticatedRequest) {
    if (req.user.role !== "ADMIN") throw new ForbiddenException("Доступ только для администратора");
    const vacancies = await this.prisma.vacancy.findMany({
      include: { company: true, industry: true },
      orderBy: { createdAt: "desc" },
    });
    return vacancies.map(formatVacancy);
  }

  @Patch("admin/vacancies/:id/moderate")
  @UseGuards(JwtAuthGuard)
  async moderateVacancy(
    @Param("id") id: string,
    @Body() body: { status: ModerationStatus; comment?: string },
    @Req() req: AuthenticatedRequest,
  ) {
    if (req.user.role !== "ADMIN") throw new ForbiddenException("Доступ только для администратора");
    if (!Object.values(ModerationStatus).includes(body.status)) {
      throw new BadRequestException("Некорректный статус модерации");
    }

    try {
      const updated = await this.prisma.vacancy.update({
        where: { id },
        data: {
          moderationStatus: body.status,
          moderationComment: body.comment !== undefined ? body.comment : undefined,
          isActive: body.status === ModerationStatus.APPROVED,
          publishedAt: body.status === ModerationStatus.APPROVED ? new Date() : undefined,
        },
        include: { company: true, industry: true },
      });
      return formatVacancy(updated);
    } catch (e: any) {
      console.error("Error updating moderation status:", e);
      throw new BadRequestException("Ошибка обновления статуса модерации в БД");
    }
  }

  @Delete("admin/vacancies/:id")
  @UseGuards(JwtAuthGuard)
  async deleteVacancyAdmin(@Param("id") id: string, @Req() req: AuthenticatedRequest) {
    if (req.user.role !== "ADMIN") throw new ForbiddenException("Доступ только для администратора");
    await this.prisma.vacancy.delete({ where: { id } });
    return { ok: true, id };
  }
}
