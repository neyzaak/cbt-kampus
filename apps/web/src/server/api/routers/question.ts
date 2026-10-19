/**
 * questionRouter — bank soal authoring (PRD §4.1, §7).
 * LECTURER/ADMIN gated (PRD §3); every read/write additionally passes
 * assertCourseAccess — lecturers only touch courses they teach.
 *
 * Versioning (PRD §4.1): create builds Question + immutable v1; update
 * APPENDS a new version and moves the currentVersion pointer — packages
 * already pinning an older version are never affected, and history is
 * never rewritten.
 *
 * Wire contracts live in @/lib/question-schemas (client-safe, shared with
 * the QuestionEditor form).
 */
import { z } from 'zod'
import { TRPCError } from '@trpc/server'
import { BloomLevel, Prisma, QuestionType, prisma } from '@cbt/db'
import { questionCreateInput, questionDraftSchema, questionUpdateInput } from '@/lib/question-schemas'
import { assertCourseAccess } from '../guards'
import { roleProcedure, router } from '../trpc'

const LECTURER = roleProcedure(['LECTURER', 'ADMIN', 'SUPER_ADMIN'])

const listInput = z.object({
  courseId: z.string().cuid(),
  type: z.nativeEnum(QuestionType).optional(),
  difficulty: z.number().int().min(1).max(5).optional(),
  bloom: z.nativeEnum(BloomLevel).optional(),
  tags: z.array(z.string().min(1).max(50)).max(10).optional(),
  search: z.string().max(200).optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(20),
})

// ── Router ────────────────────────────────────────────────────────────────

export const questionRouter = router({
  /**
   * list — paginated bank listing (current versions only). Returns
   * `versionId` — the id sections PIN (PRD §4.1/§4.2 version lock).
   */
  list: LECTURER.input(listInput).query(async ({ ctx, input }) => {
    await assertCourseAccess(input.courseId, ctx.user)

    // All currentVersion filters merge into ONE relation filter (a relation
    // key may only appear once per Prisma where).
    const versionFilter: Prisma.QuestionVersionWhereInput = {}
    if (input.type) versionFilter.type = input.type
    if (input.difficulty) versionFilter.difficulty = input.difficulty
    if (input.bloom) versionFilter.bloom = input.bloom
    if (input.search) versionFilter.stem = { contains: input.search, mode: 'insensitive' }
    if (input.tags?.length) versionFilter.tags = { hasSome: input.tags }

    const where: Prisma.QuestionWhereInput = {
      courseId: input.courseId,
      currentVersionId: { not: null },
      ...(Object.keys(versionFilter).length > 0 ? { currentVersion: versionFilter } : {}),
    }

    const [items, total] = await prisma.$transaction([
      prisma.question.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (input.page - 1) * input.pageSize,
        take: input.pageSize,
        include: { currentVersion: true },
      }),
      prisma.question.count({ where }),
    ])

    return {
      total,
      page: input.page,
      pageSize: input.pageSize,
      items: items
        .filter((q) => q.currentVersion !== null)
        .map((q) => {
          const v = q.currentVersion!
          return {
            id: q.id,
            /** PIN this into sections (current version). */
            versionId: v.id,
            type: v.type,
            stem: v.stem,
            difficulty: v.difficulty,
            bloom: v.bloom,
            tags: v.tags,
            version: v.version,
            updatedAt: q.updatedAt.toISOString(),
          }
        }),
    }
  }),

  /** create — Question + immutable v1 + pointer, in one transaction. */
  create: LECTURER.input(questionCreateInput).mutation(async ({ ctx, input }) => {
    await assertCourseAccess(input.courseId, ctx.user)

    const created = await prisma.$transaction(async (tx) => {
      const question = await tx.question.create({
        data: { courseId: input.courseId, createdById: ctx.user.id },
      })
      const version = await tx.questionVersion.create({
        data: {
          questionId: question.id,
          version: 1,
          type: input.draft.type,
          stem: input.draft.stem,
          options: (input.draft.type === 'ESSAY' ? [] : input.draft.options) as Prisma.InputJsonValue,
          answerKey: input.draft.answerKey as Prisma.InputJsonValue,
          explanation: input.draft.explanation,
          difficulty: input.draft.difficulty,
          bloom: input.draft.bloom,
          tags: input.draft.tags,
          media: (input.draft.media ?? []) as Prisma.InputJsonValue,
        },
      })
      await tx.question.update({
        where: { id: question.id },
        data: { currentVersionId: version.id },
      })
      return { id: question.id, versionId: version.id }
    })

    await prisma.auditLog.create({
      data: {
        userId: ctx.user.id,
        action: 'QUESTION.CREATED',
        entityType: 'Question',
        entityId: created.id,
        diff: { type: input.draft.type },
      },
    })

    return { id: created.id, versionId: created.versionId, version: 1 }
  }),

  /**
   * update — APPENDS a new immutable version + moves the pointer.
   * Never mutates (PRD §4.1); packages pinning older versions are safe.
   */
  update: LECTURER.input(questionUpdateInput).mutation(async ({ ctx, input }) => {
    const existing = await prisma.question.findUnique({
      where: { id: input.questionId },
      select: {
        courseId: true,
        versions: { orderBy: { version: 'desc' }, take: 1, select: { version: true } },
      },
    })
    if (!existing) throw new TRPCError({ code: 'NOT_FOUND', message: 'Question not found' })
    await assertCourseAccess(existing.courseId, ctx.user)

    const nextVersionNumber = (existing.versions[0]?.version ?? 0) + 1

    const versionId = await prisma.$transaction(async (tx) => {
      const version = await tx.questionVersion.create({
        data: {
          questionId: input.questionId,
          version: nextVersionNumber,
          type: input.draft.type,
          stem: input.draft.stem,
          options: (input.draft.type === 'ESSAY' ? [] : input.draft.options) as Prisma.InputJsonValue,
          answerKey: input.draft.answerKey as Prisma.InputJsonValue,
          explanation: input.draft.explanation,
          difficulty: input.draft.difficulty,
          bloom: input.draft.bloom,
          tags: input.draft.tags,
          media: (input.draft.media ?? []) as Prisma.InputJsonValue,
        },
      })
      await tx.question.update({
        where: { id: input.questionId },
        data: { currentVersionId: version.id },
      })
      return version.id
    })

    await prisma.auditLog.create({
      data: {
        userId: ctx.user.id,
        action: 'QUESTION.UPDATED',
        entityType: 'Question',
        entityId: input.questionId,
        diff: { version: nextVersionNumber, type: input.draft.type },
      },
    })

    return { id: input.questionId, versionId, version: nextVersionNumber }
  }),

  /**
   * get — satu soal (versi saat ini) untuk prafill editor mode edit.
   * answerKey dikembalikan karena ini endpoint pengarang (bukan peserta).
   */
  get: LECTURER
    .input(z.object({ questionId: z.string().cuid() }))
    .query(async ({ ctx, input }) => {
      const q = await prisma.question.findUnique({
        where: { id: input.questionId },
        select: {
          id: true,
          courseId: true,
          currentVersion: {
            select: {
              version: true,
              type: true,
              stem: true,
              options: true,
              answerKey: true,
              explanation: true,
              media: true,
              difficulty: true,
              bloom: true,
              tags: true,
            },
          },
        },
      })
      if (!q?.currentVersion) throw new TRPCError({ code: 'NOT_FOUND', message: 'Question not found' })
      await assertCourseAccess(q.courseId, ctx.user)
      const v = q.currentVersion
      return {
        id: q.id,
        version: v.version,
        type: v.type as string,
        stem: v.stem,
        optionsJson: v.options as unknown,
        answerKeyJson: v.answerKey as unknown,
        explanation: v.explanation,
        media: (v.media ?? []) as unknown[],
        difficulty: v.difficulty,
        bloom: v.bloom as string | null,
        tags: v.tags,
      }
    }),

  /**
   * versions — riwayat versi satu soal untuk dropdown editor (PRD 4.1:
   * versi terkunci; paket mem-pin id versi, jadi riwayat tak pernah hilang).
   */
  versions: LECTURER
    .input(z.object({ questionId: z.string().cuid() }))
    .query(async ({ ctx, input }) => {
      const q = await prisma.question.findUnique({
        where: { id: input.questionId },
        select: { courseId: true, versions: {
          orderBy: { version: 'desc' },
          select: { id: true, version: true, type: true, createdAt: true, stem: true },
        } },
      })
      if (!q) throw new TRPCError({ code: 'NOT_FOUND', message: 'Question not found' })
      await assertCourseAccess(q.courseId, ctx.user)
      return q.versions.map((v) => ({
        id: v.id,
        version: v.version,
        type: v.type as string,
        createdAt: v.createdAt.toISOString(),
        stem: v.stem.slice(0, 140),
      }))
    }),

  /**
   * import — bulk-create parsed questions (PRD §4.1/§7, rasa DOCX).
   *
   * Contract deviation (documented): file PARSING happens in the browser
   * (mammoth → lib/docx-import → instant preview before commit); the
   * server receives structured drafts and RE-VALIDATES each against the
   * wire schema (trust boundary). All-or-nothing transaction — a
   * half-imported bank is worse than a retried import.
   */
  /**
   * delete — hapus soal dari bank hanya bila TIDAK dipin paket mana pun
   * (SectionQuestion menahan versi; FK Restrict juga menahan di DB level).
   */
  delete: LECTURER
    .input(z.object({ questionId: z.string().cuid() }))
    .mutation(async ({ ctx, input }) => {
      const q = await prisma.question.findUnique({
        where: { id: input.questionId },
        select: {
          courseId: true,
          currentVersion: { select: { stem: true } },
          versions: { select: { _count: { select: { sectionItems: true } } } },
        },
      })
      if (!q) throw new TRPCError({ code: 'NOT_FOUND', message: 'Question not found' })
      await assertCourseAccess(q.courseId, ctx.user)

      const pins = q.versions.reduce((n, v) => n + v._count.sectionItems, 0)
      if (pins > 0) {
        throw new TRPCError({
          code: 'CONFLICT',
          message:
            'Soal masih dipin ' + pins + ' titik pada paket ujian — hapus dari paket dulu.',
        })
      }

      await prisma.question.delete({ where: { id: input.questionId } })
      await prisma.auditLog.create({
        data: {
          userId: ctx.user.id,
          action: 'QUESTION.DELETED',
          entityType: 'Question',
          entityId: input.questionId,
          diff: { stem: q.currentVersion?.stem.slice(0, 120) ?? '' },
        },
      })
      return { ok: true }
    }),

  import: LECTURER
    .input(
      z.object({
        courseId: z.string().cuid(),
        drafts: z.array(questionDraftSchema).min(1).max(200),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await assertCourseAccess(input.courseId, ctx.user)

      const created: string[] = []
      await prisma.$transaction(async (tx) => {
        for (const draft of input.drafts) {
          const question = await tx.question.create({
            data: { courseId: input.courseId, createdById: ctx.user.id },
          })
          const version = await tx.questionVersion.create({
            data: {
              questionId: question.id,
              version: 1,
              type: draft.type,
              stem: draft.stem,
              options: (draft.type === 'ESSAY' ? [] : draft.options) as Prisma.InputJsonValue,
              answerKey: draft.answerKey as Prisma.InputJsonValue,
              explanation: draft.explanation,
              difficulty: draft.difficulty,
              bloom: draft.bloom,
              tags: draft.tags,
              media: (draft.media ?? []) as Prisma.InputJsonValue,
            },
          })
          await tx.question.update({
            where: { id: question.id },
            data: { currentVersionId: version.id },
          })
          created.push(question.id)
        }
      })

      await prisma.auditLog.create({
        data: {
          userId: ctx.user.id,
          action: 'QUESTION.IMPORTED',
          entityType: 'Course',
          entityId: input.courseId,
          diff: { count: created.length },
        },
      })

      return { created: created.length }
    }),
    // Catatan: ekspor bank (CSV) lewat route handler /api/export/questions
    // (mutasi tRPC tidak cocok untuk unduhan file; QTI ditunda — langit-
    // langit tertulis di perencanaan fitur).

  /**
   * Autosave draft editor soal (Sprint 4): payload RAW (dosen sedang
   * mengetik — skema penuh belum kelulusan), divalidasi ulang di sisi form
   * saat restore. questionId kosong = soal baru.
   */
  saveDraft: LECTURER
    .input(
      z.object({
        courseId: z.string().cuid(),
        questionId: z.string().cuid().optional(),
        payload: z.record(z.string(), z.unknown()),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await assertCourseAccess(input.courseId, ctx.user)
      const draft = await prisma.questionDraft.upsert({
        where: {
          authorId_courseId_questionId: {
            authorId: ctx.user.id,
            courseId: input.courseId,
            questionId: input.questionId ?? '',
          },
        },
        create: {
          authorId: ctx.user.id,
          courseId: input.courseId,
          questionId: input.questionId ?? '',
          payload: input.payload as Prisma.InputJsonValue,
        },
        update: { payload: input.payload as Prisma.InputJsonValue },
      })
      return { savedAt: draft.updatedAt }
    }),

  getDraft: LECTURER
    .input(
      z.object({
        courseId: z.string().cuid(),
        questionId: z.string().cuid().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      await assertCourseAccess(input.courseId, ctx.user)
      const draft = await prisma.questionDraft.findUnique({
        where: {
          authorId_courseId_questionId: {
            authorId: ctx.user.id,
            courseId: input.courseId,
            questionId: input.questionId ?? '',
          },
        },
      })
      return draft ? (draft.payload as Record<string, unknown>) : null
    }),

  deleteDraft: LECTURER
    .input(
      z.object({
        courseId: z.string().cuid(),
        questionId: z.string().cuid().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const count = await prisma.questionDraft.deleteMany({
        where: {
          authorId: ctx.user.id,
          courseId: input.courseId,
          questionId: input.questionId ?? '',
        },
      })
      return { deleted: count.count }
    }),
})
