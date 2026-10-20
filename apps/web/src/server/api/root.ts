/**
 * Root router — the app-wide contract, NAMESPACED per feature.
 * router({ ... }) — NOT mergeRouters: mergeRouters flattens procedure names
 * and breaks client paths like api.exam.join. The inferred `AppRouter` type
 * is the single source of truth shared by client and server.
 */
import { router } from './trpc'
import { examRouter } from './routers/exam'
import { questionRouter } from './routers/question'
import { packageRouter } from './routers/package'
import { proctorRouter } from './routers/proctor'
import { gradingRouter } from './routers/grading'
import { adminRouter } from './routers/admin'
import { scheduleRouter } from './routers/schedule'
import { searchRouter } from './routers/search'
import { notificationRouter } from './routers/notification'
import { userRouter } from './routers/user'

export const appRouter = router({
  exam: examRouter,
  question: questionRouter,
  package: packageRouter,
  proctor: proctorRouter,
  grading: gradingRouter,
  admin: adminRouter,
  schedule: scheduleRouter,
  search: searchRouter,
  notification: notificationRouter,
  user: userRouter,
})

export type AppRouter = typeof appRouter
