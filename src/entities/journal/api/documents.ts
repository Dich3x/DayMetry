import { removePage } from '../model/pageTree'
import { db } from './database'
import { attachments, type DocumentPage } from '../model/documents'
import { commit, type StoredFile } from './repository'

export function getFile(id: string) {
  return db.files.get(id)
}

export async function editPage(
  id: string,
  change: (page: DocumentPage) => void,
  files?: { put?: StoredFile[]; remove?: string[] },
) {
  await commit((data) => {
    const page = data.projectPages.find((p) => p.id === id)
    if (!page) throw Error('Страница удалена')
    change(page)
    page.updatedAt = Date.now()
  }, files)
}
export async function deletePage(id: string) {
  const remove: string[] = []
  await commit(
    (data) => {
      const page = data.projectPages.find((p) => p.id === id)
      if (!page) return
      remove.push(...attachments([page]).map((file) => file.id))
      removePage(data.projectPages, id)
    },
    { remove },
  )
}
export async function deleteProject(id: string) {
  const remove: string[] = []
  await commit(
    (data) => {
      const pages = data.projectPages.filter((p) => p.projectId === id)
      remove.push(...attachments(pages).map((file) => file.id))
      data.projectPages = data.projectPages.filter((p) => p.projectId !== id)
      const secret = data.projects.find((p) => p.id === id)?.private
      data.projects = data.projects.filter((p) => p.id !== id)
      for (const task of data.tasks)
        if (task.project === id) {
          if (secret) task.private = true
          task.project = ''
        }
    },
    { remove },
  )
}
