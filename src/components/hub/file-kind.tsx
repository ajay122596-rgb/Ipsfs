import {
  FileArchive,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  File as FileIcon,
} from 'lucide-react'
import { type FileKind, fileKindFor } from '@/lib/hub-client'

/**
 * One consistent icon + accent per file family, used by the upload card and
 * the shared-files list so a .py, a .csv or a .zip always looks the same.
 */
const KIND_META: Record<
  FileKind,
  { Icon: typeof FileIcon; tile: string }
> = {
  code: { Icon: FileCode2, tile: 'bg-[#ff9a6517] text-[#FF9A65]' },
  sheet: { Icon: FileSpreadsheet, tile: 'bg-[#12b8861a] text-[#12B886]' },
  image: { Icon: FileImage, tile: 'bg-[#ff786f1a] text-[#FF786F]' },
  text: { Icon: FileText, tile: 'bg-[#e9cb9122] text-[#E9CB91]' },
  archive: { Icon: FileArchive, tile: 'bg-[#8885a524] text-[#A5A2C2]' },
  other: { Icon: FileIcon, tile: 'bg-[#26394c33] text-[#9B98B5]' },
}

export function kindMetaFor(name: string) {
  return KIND_META[fileKindFor(name)]
}
