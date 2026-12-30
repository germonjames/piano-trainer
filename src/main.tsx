import { render } from 'preact'
import './ui/estilos.css'
import { App } from './app'
import { simularVersionNueva, vigilarVersion } from './ui/version'

vigilarVersion()
;(window as unknown as { versionNueva: () => void }).versionNueva = simularVersionNueva

render(<App />, document.getElementById('app')!)
