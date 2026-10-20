import { redirect } from 'next/navigation'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/server/auth'
import { AppShell } from '@/components/layout/app-shell'
import { ADMIN_NAV } from '@/lib/nav'
import { AuditPanel } from '@/components/admin/audit-panel'

export const dynamic = 'force-dynamic'

/**
 * /admin/audit �?" panel admin SIAKAD webhook (ADMIN/SUPER_ADMIN saja):
 * daftar job gagal + coba ulang manual. Dosen biasa diarahkan keluar.
 */
export default async function AuditPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/login?callbackUrl=/admin/audit')
  if (!['ADMIN', 'SUPER_ADMIN'].includes(session.user.role)) redirect('/admin')

  return (
    <AppShell
      role={session.user.role}
      userName={session.user.name ?? 'Admin'}
      userTitle="Audit Antrean"
      nav={ADMIN_NAV}
    >
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-space-lg">
        <div>
          <h1 className="text-headline-md text-on-surface">Audit Antrean SIAKAD</h1>
          <p className="text-body-sm text-on-surface-variant">
            Pengiriman nilai ke SIAKAD yang gagal (maksimal 50 kegagalan terbaru, disimpan 7 hari) +
            penghitung antrean. Coba ulang bersifat manual dan tercatat di audit log.
          </p>
        </div>
        <AuditPanel />
      </div>
    </AppShell>
  )
}
