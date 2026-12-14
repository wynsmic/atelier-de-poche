import { useState } from 'react'
import { Navigate, NavLink, Route, Routes, useNavigate } from 'react-router-dom'
import { ProjectLayout } from './components/ProjectLayout'
import { NewProjectDialog } from './components/NewProjectDialog'
import { Logo, Wordmark } from './components/Brand'
import { Button, EmptyState, Icon, Ring } from './components/ui'
import { Overview } from './features/overview/Overview'
import { PackagePage } from './features/packages/PackagePage'
import { PackagesPage } from './features/packages/PackagesPage'
import { ProductPage } from './features/products/ProductPage'
import { RequirementPage } from './features/requirement/RequirementPage'
import { ShoppingPage } from './features/shopping/ShoppingPage'
import { StudyPage } from './features/studies/StudyPage'
import { euro0 } from './lib/format'
import { useProjects } from './lib/queries'
import { THEME_LABEL, useTheme } from './lib/theme'

export default function App() {
  const projects = useProjects()
  const theme = useTheme()
  const navigate = useNavigate()
  const [creating, setCreating] = useState(false)

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <Logo size={38} />
          <Wordmark sub="Vos achats d’équipement, maîtrisés" />
        </div>
        <div className="sidebar-head">
          <span className="eyebrow">Projets</span>
          <button type="button" className="icon-btn" onClick={() => setCreating(true)} aria-label="Nouveau projet" title="Nouveau projet">
            <Icon name="plus" size={16} />
          </button>
        </div>
        <nav className="project-list">
          {projects.data?.map((p) => (
            <NavLink key={p.id} to={`/p/${p.id}`} className="project-link">
              <Ring value={p.completion} size={34} />
              <span>
                <b>{p.name}</b>
                <span className="small muted mono">
                  {euro0(p.committedEur)} / {euro0(p.budgetEur)}
                </span>
              </span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          <button type="button" className="theme-btn" onClick={theme.cycle}>
            <Icon name={theme.mode === 'light' ? 'sun' : theme.mode === 'dark' ? 'moon' : 'auto'} size={16} />
            {THEME_LABEL[theme.mode]}
          </button>
        </div>
      </aside>

      <main className="main">
        <Routes>
          <Route
            path="/"
            element={
              projects.isLoading ? null : projects.data?.length ? (
                <Navigate to={`/p/${projects.data[0]!.id}`} replace />
              ) : (
                <EmptyState icon="layers" title="Aucun projet" action={<Button variant="primary" icon="plus" onClick={() => setCreating(true)}>Nouveau projet</Button>}>
                  Décrivez ce que vous voulez réaliser et votre budget ; L’Atelier de Poche vous aide à le transformer en liste d’achats maîtrisée.
                </EmptyState>
              )
            }
          />
          <Route path="/p/:projectId" element={<ProjectLayout />}>
            <Route index element={<Overview />} />
            <Route path="besoin" element={<RequirementPage />} />
            <Route path="postes" element={<PackagesPage />} />
            <Route path="postes/:packageId" element={<PackagePage />} />
            <Route path="produits/:productId" element={<ProductPage />} />
            <Route path="produits/:productId/enquete" element={<StudyPage />} />
            <Route path="courses" element={<ShoppingPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      {creating && <NewProjectDialog onClose={() => setCreating(false)} onCreated={(id) => navigate(`/p/${id}/besoin`)} />}
    </div>
  )
}
