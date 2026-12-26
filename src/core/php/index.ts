import { Index, type Source } from '../model'
import { parsePHP, type Unit } from './ast'
import { ClassMap } from './classes'
import { linkClasses } from './links'
import { linkRoutes } from './routes'

export function indexPHP(index: Index, sources: Source[]) {
  const units: Unit[] = []
  for (const source of sources) {
    if (!source.path.endsWith('.php')) continue
    try {
      units.push(...parsePHP(source))
    } catch (error) {
      index.warn(source.path, error instanceof Error ? error.message : 'Could not parse PHP')
    }
  }
  const classes = new ClassMap(index, units)
  linkClasses(classes)
  for (const unit of units) linkRoutes(classes, unit)
}
