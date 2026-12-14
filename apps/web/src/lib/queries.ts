import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Id, ProjectView } from '@atelier/shared'
import { api, ApiError } from './api'
import { celebrate } from './celebrate'
import { useToast } from './toast'

export const keys = {
  health: ['health'] as const,
  projects: ['projects'] as const,
  project: (id: Id) => ['project', id] as const,
}

export const useHealth = () => useQuery({ queryKey: keys.health, queryFn: api.health })
export const useProjects = () => useQuery({ queryKey: keys.projects, queryFn: api.projects.list })
export const useProject = (id: Id | undefined) =>
  useQuery({
    queryKey: keys.project(id ?? ''),
    queryFn: () => api.projects.get(id!),
    enabled: !!id,
    // Un projet introuvable ne reviendra pas : inutile de réessayer.
    retry: (count, err) => !(err instanceof ApiError && err.status === 404) && count < 1,
  })

/** Range une vue de projet renvoyée par l'API et rafraîchit la liste des projets. */
export function useStoreProject() {
  const qc = useQueryClient()
  return (view: ProjectView) => {
    qc.setQueryData(keys.project(view.id), view)
    void qc.invalidateQueries({ queryKey: keys.projects })
  }
}

type ProjectApi = ReturnType<typeof api.forProject>

/**
 * Lance une commande sur un projet : le serveur renvoie la vue recalculée (totaux, alertes),
 * qui remplace le cache. Confirmation ou erreur affichée en toast.
 */
export function useProjectCommand(projectId: Id) {
  const qc = useQueryClient()
  const store = useStoreProject()
  const toast = useToast()
  const m = useMutation({
    mutationFn: ({ run }: { run: (p: ProjectApi) => Promise<ProjectView>; ok?: string }) => run(api.forProject(projectId)),
    onSuccess: (view, { ok }) => {
      const before = qc.getQueryData<ProjectView>(keys.project(projectId))
      store(view)
      // Récompense : un poste vient d'être entièrement équipé.
      const done = view.packages.find((p) => p.state === 'purchased' && before?.packages.find((b) => b.id === p.id)?.state !== 'purchased')
      if (done && before) {
        celebrate()
        toast(`${done.name} : poste équipé !`)
      } else if (ok) toast(ok)
    },
    onError: (err) => toast((err as Error).message, 'bad'),
  })
  return {
    run: (run: (p: ProjectApi) => Promise<ProjectView>, ok?: string) => m.mutateAsync({ run, ok }).then(() => true, () => false),
    pending: m.isPending,
  }
}
