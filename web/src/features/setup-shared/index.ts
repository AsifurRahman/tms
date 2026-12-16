/**
 * Shared setup UI kit. Feature agents (setup-network, setup-fleet, setup-org) import from here instead of
 * inventing their own page layout, tables, fields or dialogs.
 *
 *   SetupPage, SetupSection, SetupDemoBanner          page layout (breadcrumb to /setup + demo banner)
 *   DataTable (Column<T>), ActivePill                  lists
 *   Field, TextField, TextAreaField, NumberField, SelectField (SelectOption), ToggleField, TimeField, FormGrid, Button
 *   Modal, ConfirmDialog                               dialogs
 *   useSetupMutation, useSetupErrorMessage, useFieldError, SetupErrorText   store calls + bilingual errors
 *   useCanEditSetup                                    false for MANAGER (view only): hide/disable edit controls
 *   setupSharedStrings                                 shared words (active, edit, add, days, bus types...)
 */
export { ActivePill, DataTable, type Column } from './DataTable'
export { ConfirmDialog, Modal } from './dialogs'
export {
  Button,
  Field,
  FormGrid,
  NumberField,
  SelectField,
  TextAreaField,
  TextField,
  TimeField,
  ToggleField,
  type SelectOption,
} from './fields'
export { SetupErrorText, useCanEditSetup, useFieldError, useSetupErrorMessage, useSetupMutation } from './hooks'
export { SetupDemoBanner, SetupPage, SetupSection } from './SetupPage'
export { setupSharedStrings } from './strings'
