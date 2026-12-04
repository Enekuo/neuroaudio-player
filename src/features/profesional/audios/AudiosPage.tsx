import { Link, Route, Routes, useLocation } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Chip from '@mui/material/Chip'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import Typography from '@mui/material/Typography'
import HelpOutlineRounded from '@mui/icons-material/HelpOutlineRounded'
import { useAuth } from '../../auth/context/AuthContext'
import { animacionEntrada } from '../theme/movimiento'
import AudiosGenerales from './AudiosGenerales'
import { ProveedorAccesos } from '../listas/ContextoAccesos'
import AudiosPersonales from './AudiosPersonales'
import PaginaPersona from './PaginaPersona'

type Pestana = 'generales' | 'personales'

/**
 * Página Audios del panel (/profesional/audios), con dos pestañas:
 * - «Audios generales» (/profesional/audios): los que ven todos tus
 *   oyentes con acceso.
 * - «Para una persona» (/profesional/audios/personas): una tarjeta por
 *   persona; cada una abre lo suyo (/profesional/audios/personas/{uid}).
 */
function AudiosPage() {
  const { user } = useAuth()
  const { pathname } = useLocation()
  const pestana: Pestana = pathname.includes('/audios/personas')
    ? 'personales'
    : 'generales'

  if (!user) {
    return (
      <Alert severity="warning">Inicia sesión para gestionar tus audios.</Alert>
    )
  }

  // La página de una persona es otra pantalla (sin cabecera ni pestañas).
  if (/\/audios\/personas\/[^/]+/.test(pathname)) {
    return (
      <ProveedorAccesos uid={user.uid}>
        <Routes>
          <Route path="personas/:oyenteUid" element={<PaginaPersona uid={user.uid} />} />
        </Routes>
      </ProveedorAccesos>
    )
  }

  return (
    <Box component="section" aria-labelledby="audios-titulo">
      <Box sx={{ mb: 2.5 }}>
        <Typography
          id="audios-titulo"
          variant="h5"
          component="h1"
          sx={{ fontWeight: 400 }}
        >
          Audios
        </Typography>
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            flexWrap: 'wrap',
            mt: 0.75,
          }}
        >
          <Typography variant="body2" color="text.secondary">
            Tus audios publicados los escuchan las personas que tienen acceso a
            ti.
          </Typography>
          {/* Cómo se cobra la cuota de acceso aún no está decidido. */}
          <Chip
            size="small"
            icon={<HelpOutlineRounded />}
            label="Cuota de acceso: por decidir"
            color="warning"
            variant="outlined"
          />
        </Box>
      </Box>

      <Tabs
        value={pestana}
        aria-label="Tipos de audio"
        sx={{ mb: 3, borderBottom: 1, borderColor: 'divider' }}
      >
        <Tab
          value="generales"
          label="Audios generales"
          component={Link}
          to="/profesional/audios"
          id="pestana-generales"
          aria-controls="panel-audios"
        />
        <Tab
          value="personales"
          label="Para una persona"
          component={Link}
          to="/profesional/audios/personas"
          id="pestana-personales"
          aria-controls="panel-audios"
        />
      </Tabs>

      <Box
        key={pestana}
        id="panel-audios"
        role="tabpanel"
        aria-labelledby={`pestana-${pestana}`}
        sx={animacionEntrada({ duracion: 220, distancia: 6 })}
      >
        {pestana === 'generales' ? (
          <AudiosGenerales uid={user.uid} />
        ) : (
          <ProveedorAccesos uid={user.uid}>
            <AudiosPersonales uid={user.uid} />
          </ProveedorAccesos>
        )}
      </Box>
    </Box>
  )
}

export default AudiosPage
