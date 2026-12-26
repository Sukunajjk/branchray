import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { Job, Progress, Result } from './io/analysis.worker'
import type { Selection } from './io/local'
import WorkerModule from './io/analysis.worker?worker&inline'
import { demo } from './demo'
import { Workspace } from './ui/Workspace'
import { DropOverlay, fromFiles, IndexProgress, OpenDialog } from './ui/Dialogs'
import { Mark } from './ui/icons'
import './styles/base.css'
import './styles/workspace.css'
import './styles/inspector.css'
import './styles/dialogs.css'
import './styles/responsive.css'

type Picker = { compare: boolean; initial?: Selection }
interface State extends Result {
  revision: number
  demo: boolean
}

function App() {
  const [loaded, setLoaded] = useState<State>()
  const [picker, setPicker] = useState<Picker>()
  const [stage, setStage] = useState<string>()
  const [error, setError] = useState<string>()
  const [dragging, setDragging] = useState(false)
  const worker = useRef<Worker | undefined>(undefined)
  const count = useRef(0)
  const depth = useRef(0)
  function stop() {
    worker.current?.terminate()
    worker.current = undefined
    setStage(undefined)
    setError(undefined)
    if (!loaded) setPicker({ compare: false })
  }
  function load(job: Job, isDemo = false) {
    worker.current?.terminate()
    setPicker(undefined)
    setError(undefined)
    setStage('Starting the local indexer')
    const revision = ++count.current
    const fail = (message: string) => {
      worker.current?.terminate()
      worker.current = undefined
      setStage(undefined)
      setError(message)
    }
    try {
      const active = new WorkerModule()
      worker.current = active
      active.onmessage = ({ data }: { data: Progress }) => {
        if (worker.current !== active) return
        if ('error' in data) fail(data.error)
        else if ('stage' in data) setStage(data.stage)
        else {
          setLoaded({ ...data, revision, demo: isDemo })
          setStage(undefined)
          active.terminate()
          worker.current = undefined
        }
      }
      active.onerror = (e) => {
        if (worker.current === active)
          fail(e.message || 'Could not start the analysis worker in this browser.')
      }
      active.postMessage(job)
    } catch (error) {
      fail(error instanceof Error ? error.message : 'Could not start indexer.')
    }
  }
  useEffect(() => {
    const payload = document.getElementById('project-data')?.textContent
    if (payload) {
      try {
        load(JSON.parse(payload))
      } catch {
        setError('This report contains invalid project data.')
      }
    } else load(demo(), true)
    return () => worker.current?.terminate()
  }, [])

  function open(compare: boolean) {
    setError(undefined)
    setPicker({ compare })
  }

  return (
    <div
      className="shell"
      onDragEnter={(e) => {
        if (!e.dataTransfer.types.includes('Files') || picker || stage || error) return
        e.preventDefault()
        if (++depth.current === 1) setDragging(true)
      }}
      onDragLeave={() => {
        if (--depth.current <= 0) {
          depth.current = 0
          setDragging(false)
        }
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        depth.current = 0
        setDragging(false)
        if (!stage && !picker && !error && e.dataTransfer.files.length)
          setPicker({ compare: false, initial: fromFiles([...e.dataTransfer.files]) })
      }}
    >
      {loaded ? (
        <Workspace
          key={loaded.revision}
          project={loaded.project}
          review={loaded.review}
          demo={loaded.demo}
          open={open}
          busy={!!(picker || stage || error)}
        />
      ) : (
        <div className="loading">
          <Mark size={38} />
          <span>Branchray</span>
          <small>{stage}</small>
        </div>
      )}
      {picker && (
        <OpenDialog
          project={loaded?.project}
          compare={picker.compare}
          initial={picker.initial}
          onAnalyze={(data) => load(data)}
          onClose={() => {
            setPicker(undefined)
            if (!loaded) load(demo(), true)
          }}
          onDemo={() => load(demo(), true)}
        />
      )}
      {((stage && loaded) || error) && (
        <IndexProgress stage={stage} error={error} close={stop} open={() => open(false)} />
      )}
      {dragging && <DropOverlay />}
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
