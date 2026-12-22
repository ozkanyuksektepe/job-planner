import { useState, type ReactNode } from 'react'
import { Check, Copy, DatabaseBackup, Download, FileJson, FolderSync, FileSpreadsheet, History, RotateCcw } from 'lucide-react'
import { ConfirmModal } from '../components/Modal'
import type { BackupInfo, BackupKind, BackupMirror } from '../lib/api'
import Layout from '../components/Layout'
import { Button, buttonClass, Card, cn, EmptyState, fieldClass, Page, PageHeader, Spinner } from '../components/ui'
import { useBackups, useCreateBackup, useRestoreBackup, useSetBackupMirror } from '../lib/hooks'
import { toast } from '../lib/toast'

const dateTimeFmt = new Intl.DateTimeFormat('tr-TR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})
const relFmt = new Intl.RelativeTimeFormat('tr', { numeric: 'auto' })

const KIND_LABEL: Record<BackupKind, string> = {
  auto: 'Otomatik',
  manual: 'Elle alındı',
  update: 'Güncelleme öncesi',
  restore: 'Yedeğe dönmeden önce',
}

/** "3 saat önce", "dün", … */
function ago(iso: string): string {
  const s = (new Date(iso).getTime() - Date.now()) / 1000
  const abs = Math.abs(s)
  if (abs < 60) return 'az önce'
  if (abs < 3600) return relFmt.format(Math.round(s / 60), 'minute')
  if (abs < 86_400) return relFmt.format(Math.round(s / 3600), 'hour')
  return relFmt.format(Math.round(s / 86_400), 'day')
}

function size(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export default function BackupPage() {
  const { data, isPending, error } = useBackups()
  const create = useCreateBackup()
  const [copied, setCopied] = useState(false)
  const latest = data?.backups[0]
  const restore = useRestoreBackup()
  const [restoring, setRestoring] = useState<BackupInfo | null>(null)

  const restoreTo = (b: BackupInfo, isUndo = false) =>
    restore.mutate(b.name, {
      onSuccess: ({ safety }) =>
        toast({
          message: isUndo
            ? 'Geri yüklemeden önceki hale dönüldü'
            : `${dateTimeFmt.format(new Date(b.created_at))} yedeğine dönüldü`,
          duration: isUndo ? undefined : 15_000,
          undo: isUndo ? undefined : () => restoreTo(safety, true),
        }),
      onError: (e) => toast({ message: `Geri yüklenemedi: ${e.message}` }),
    })

  const backupNow = () =>
    create.mutate(undefined, {
      onSuccess: (b) =>
        toast({ message: b.mirror_error ? 'Yedek alındı ama ikinci klasöre kopyalanamadı' : 'Yedek alındı' }),
      onError: (e) => toast({ message: `Yedek alınamadı: ${e.message}` }),
    })

  const copyDir = async () => {
    if (!data) return
    await navigator.clipboard.writeText(data.dir)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <Layout active="backup">
      <Page>
        <PageHeader
          title="Yedekler"
          description="Verileriniz her gün otomatik olarak yedeklenir. İsterseniz şimdi de yedek alabilir, indirebilirsiniz."
          actions={
            <Button
              variant="primary"
              icon={DatabaseBackup}
              onClick={backupNow}
              disabled={create.isPending}
            >
              {create.isPending ? 'Yedekleniyor…' : 'Şimdi yedekle'}
            </Button>
          }
        />

        {isPending ? (
          <Spinner />
        ) : error ? (
          <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">Yedekler okunamadı: {error.message}</p>
        ) : (
          data && (
            <div className="space-y-6">
              <Card className="grid gap-5 p-5 sm:grid-cols-3">
                <Fact label="Son yedek">
                  {latest ? (
                    <>
                      <span className="text-zinc-900">{ago(latest.created_at)}</span>
                      <span className="block text-xs text-zinc-400">{dateTimeFmt.format(new Date(latest.created_at))}</span>
                    </>
                  ) : (
                    <span className="text-zinc-500">Henüz yok</span>
                  )}
                </Fact>
                <Fact label="Otomatik yedek">
                  <span className="text-zinc-900">Günde bir</span>
                  <span className="block text-xs text-zinc-400">Her türden son {data.keep} yedek saklanır</span>
                </Fact>
                <Fact label="Klasör">
                  <button
                    onClick={copyDir}
                    className="group flex max-w-full items-center gap-1.5 text-left"
                    title="Yolu kopyala"
                  >
                    <span className="truncate font-mono text-xs text-zinc-700">{data.dir}</span>
                    {copied ? (
                      <Check className="size-3.5 shrink-0 text-emerald-600" />
                    ) : (
                      <Copy className="size-3.5 shrink-0 text-zinc-400 group-hover:text-zinc-700" />
                    )}
                  </button>
                </Fact>
              </Card>

              <MirrorCard key={data.mirror.dir} mirror={data.mirror} />

              <section>
                <h2 className="mb-2.5 flex items-center gap-1.5 px-1 text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
                  Yedek dosyaları <span className="font-medium text-zinc-300 tabular-nums">{data.backups.length}</span>
                </h2>
                {data.backups.length === 0 ? (
                  <EmptyState
                    icon={History}
                    title="Henüz yedek yok"
                    action={
                      <Button variant="primary" icon={DatabaseBackup} onClick={backupNow} disabled={create.isPending}>
                        Şimdi yedekle
                      </Button>
                    }
                  >
                    İlk yedek birazdan kendiliğinden alınır; beklemek istemezseniz şimdi alabilirsiniz.
                  </EmptyState>
                ) : (
                  <ul className="divide-y divide-zinc-100 rounded-xl border border-zinc-200/80 bg-white shadow-card">
                    {data.backups.map((b, i) => (
                      <li key={b.name} className="flex items-center gap-3 px-4 py-3">
                        <DatabaseBackup className="size-4 shrink-0 text-zinc-400" />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm text-zinc-900">
                            {dateTimeFmt.format(new Date(b.created_at))}
                            {i === 0 && (
                              <span className="ml-2 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-600">
                                En yeni
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-zinc-500">
                            {KIND_LABEL[b.kind]} · {ago(b.created_at)} · {size(b.size)}
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={RotateCcw}
                          disabled={restore.isPending}
                          onClick={() => setRestoring(b)}
                          title="Tüm verileri bu yedekteki haline döndür"
                        >
                          <span className="sr-only sm:not-sr-only">Bu yedeğe dön</span>
                        </Button>
                        <a
                          href={`/api/backups/${encodeURIComponent(b.name)}`}
                          download
                          className={buttonClass('ghost', 'sm')}
                          title="Yedek dosyasını indir"
                        >
                          <Download className="size-3.5" />
                          <span className="sr-only sm:not-sr-only">İndir</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <Card className="flex flex-wrap items-center gap-4 p-5">
                <span className="flex size-9 items-center justify-center rounded-lg bg-zinc-100">
                  <FileJson className="size-4 text-zinc-500" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-sm font-semibold text-zinc-900">Dışa aktar</h2>
                  <p className="text-[13px] text-zinc-500">
                    Tüm proje, görev ve notları başka bir yerde de açabileceğiniz bir JSON dosyası olarak indirin.
                  </p>
                </div>
                <a href="/api/export" download className={buttonClass('secondary', 'md')}>
                  <Download className="size-4" />
                  JSON indir
                </a>
              </Card>

              <Card className="flex flex-wrap items-center gap-4 p-5">
                <span className="flex size-9 items-center justify-center rounded-lg bg-zinc-100">
                  <FileSpreadsheet className="size-4 text-zinc-500" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-sm font-semibold text-zinc-900">Tablo olarak</h2>
                  <p className="text-[13px] text-zinc-500">
                    Tüm görevleri Excel ya da Numbers'ta açılan bir CSV dosyası olarak indirin (gün, saat, süre, proje,
                    durum…).
                  </p>
                </div>
                <a href="/api/export.csv" download className={buttonClass('secondary', 'md')}>
                  <Download className="size-4" />
                  CSV indir
                </a>
              </Card>

              <div className="rounded-xl border border-dashed border-zinc-200 px-5 py-4 text-[13px] leading-relaxed text-zinc-500">
                <b className="font-semibold text-zinc-700">Yedeğe dönmek:</b> listede “Bu yedeğe dön”e basın. Tüm
                görevler, projeler ve notlar o yedekteki haline döner; önce mevcut hali kendiliğinden yedeklenir, bu yüzden
                bildirimden ya da listedeki o yedekten geri alabilirsiniz. Başka bir bilgisayardan gelen bir yedeği
                kullanmak için dosyayı yukarıdaki klasöre aynı ad biçimiyle koyun.
              </div>
            </div>
          )
        )}

        <ConfirmModal
          open={restoring != null}
          onClose={() => setRestoring(null)}
          onConfirm={() => {
            if (restoring) restoreTo(restoring)
            setRestoring(null)
          }}
          title="Bu yedeğe dönülsün mü?"
          message={
            <>
              Tüm görevler, projeler, notlar ve çöp kutusu{' '}
              <b className="font-semibold text-zinc-800">
                {restoring && dateTimeFmt.format(new Date(restoring.created_at))}
              </b>{' '}
              tarihindeki haline döner; sonradan yapılan değişiklikler kaybolur. Mevcut hal önce yedeklenir, isterseniz
              ondan geri dönebilirsiniz.
            </>
          }
          confirmLabel="Bu yedeğe dön"
        />
      </Page>
    </Layout>
  )
}

/** The second folder backups are copied to, so a broken disk does not take them all. */
function MirrorCard({ mirror }: { mirror: BackupMirror }) {
  const save = useSetBackupMirror()
  const [editing, setEditing] = useState(false)
  const [dir, setDir] = useState(mirror.dir)
  const on = mirror.dir !== ''
  const icloud = (d: string) => d !== '' && d === mirror.suggested

  const set = (d: string) =>
    save.mutate(d, {
      onSuccess: (m) => {
        setEditing(false)
        toast({ message: m.dir ? 'Yedekler ikinci klasöre de kopyalandı' : 'İkinci klasöre kopyalama kapatıldı' })
      },
    })

  return (
    <Card className={cn('p-5', mirror.error && 'border-rose-200')}>
      <div className="flex flex-wrap items-center gap-4">
        <span className="flex size-9 items-center justify-center rounded-lg bg-zinc-100">
          <FolderSync className="size-4 text-zinc-500" />
        </span>
        <div className="min-w-0 flex-1 basis-56">
          <h2 className="text-sm font-semibold text-zinc-900">İkinci klasöre kopya</h2>
          {on ? (
            <p className="truncate text-[13px] text-zinc-500" title={mirror.dir}>
              {icloud(mirror.dir) ? 'iCloud Drive › jobPlanner Yedekleri' : mirror.dir}
            </p>
          ) : (
            <p className="text-[13px] text-zinc-500">
              Yedekler şu an yalnızca bu diskte. Disk bozulursa kaybolmamaları için başka bir yere de kopyalayın.
            </p>
          )}
        </div>
        {!editing && (
          <div className="flex flex-wrap gap-2">
            {on ? (
              <Button variant="ghost" onClick={() => set('')} disabled={save.isPending}>
                Kapat
              </Button>
            ) : (
              mirror.suggested && (
                <Button variant="primary" onClick={() => set(mirror.suggested)} disabled={save.isPending}>
                  {save.isPending ? 'Kopyalanıyor…' : 'iCloud Drive’a kopyala'}
                </Button>
              )
            )}
            <Button
              onClick={() => {
                save.reset()
                setEditing(true)
              }}
              disabled={save.isPending}
            >
              {on ? 'Değiştir' : 'Başka klasör…'}
            </Button>
          </div>
        )}
      </div>

      {editing && (
        <form
          className="mt-4 flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (dir.trim()) set(dir)
          }}
        >
          <input
            autoFocus
            value={dir}
            onChange={(e) => setDir(e.target.value)}
            placeholder="/Volumes/Diskim/jobPlanner"
            aria-label="Klasörün tam yolu"
            spellCheck={false}
            className={cn(fieldClass, 'min-w-56 flex-1 font-mono text-xs!')}
          />
          <Button
            variant="ghost"
            type="button"
            onClick={() => {
              save.reset()
              setDir(mirror.dir)
              setEditing(false)
            }}
          >
            Vazgeç
          </Button>
          <Button variant="primary" type="submit" disabled={!dir.trim() || save.isPending}>
            {save.isPending ? 'Kopyalanıyor…' : 'Kaydet'}
          </Button>
        </form>
      )}

      {(save.error || mirror.error) && (
        <p role="alert" className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-[13px] text-rose-700">
          {save.error ? save.error.message : `Son kopyalama başarısız: ${mirror.error} Saatte bir yeniden denenir.`}
        </p>
      )}
    </Card>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="mb-1 text-xs font-medium text-zinc-500">{label}</div>
      <div className="text-sm">{children}</div>
    </div>
  )
}
