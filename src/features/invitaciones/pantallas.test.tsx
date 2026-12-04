import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

// Sin Firebase: solo se pinta lo que se ve en cada caso.
vi.mock('../../lib/firebase', () => ({ db: {}, storage: {}, auth: {} }))
vi.mock('../cuenta/cuentaService', () => ({
  entrarConGoogle: vi.fn(),
  leerCuenta: vi.fn(),
  crearCuentaOyente: vi.fn(),
}))
vi.mock('../cuenta/useCuenta', () => ({ useCuenta: vi.fn() }))

const { VistaInvitacion } = await import('./InvitacionPage')
const { VistaInvitar } = await import('../profesional/invitar/DialogoInvitar')
const { VistaAvisoDeAcceso } = await import('./AvisoDeAcceso')
const { avisarNuevosAccesos, avisoDeAccesoActual, cerrarAvisoDeAcceso, vaciarAvisosDeAcceso } =
  await import('./avisosDeAcceso')
const { enlaceInvitacion } = await import('./modelo')
const { perfilVacio } = await import('../perfilProfesional/modelo')
type EnlacePublico = import('./modelo').EnlacePublico
type Estado = import('./modelo').EstadoInvitacion | 'cargando'

const ENLACE: EnlacePublico = {
  profesionalUid: 'lucia',
  nombre: 'Lucía Pérez',
  frase: 'Hipnosis para dormir mejor',
  foto: null,
}

/** Solo el texto, sin etiquetas ni espacios repetidos. */
const texto = (html: string) =>
  html
    // Los estilos que MUI mete en línea al pintar en el servidor.
    .replace(/<style[^>]*>[\s\S]*?<\/style>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()

function pagina(
  estado: Estado,
  extra: Partial<Parameters<typeof VistaInvitacion>[0]> = {},
) {
  return renderToStaticMarkup(
    <MemoryRouter>
      <VistaInvitacion
        estado={estado}
        enlace={ENLACE}
        foto={null}
        conSesion={false}
        correo={null}
        enviando={false}
        error={null}
        onContinuar={() => {}}
        onIr={() => {}}
        {...extra}
      />
    </MemoryRouter>,
  )
}

describe('página de invitación /i/{token}', () => {
  it('cabecera: iniciales sobre el degradado, «Te invita a NeuroAudio», nombre y frase', () => {
    const html = pagina('entrar')
    expect(html).toContain('class="invitacion__avatar"')
    expect(texto(html)).toContain('LP Te invita a NeuroAudio Lucía Pérez «Hipnosis para dormir mejor»')
  })

  it('con foto, la foto en el círculo', () => {
    const html = pagina('entrar', { foto: 'blob:foto' })
    expect(html).toMatch(/<img src="blob:foto" alt=""/)
  })

  it('sin sesión: botón de Google, con qué Gmail entrar y la línea legal', () => {
    const html = pagina('entrar')
    const t = texto(html)
    expect(html).toContain('registro__boton--google')
    expect(t).toContain('Continuar con Google')
    expect(t).toContain(
      'Entra con el Gmail que le has dado a Lucía Pérez. Si aún no tienes cuenta, crearemos tu cuenta de oyente.',
    )
    expect(t).toContain('Al continuar, aceptas los Términos del servicio y la Política de privacidad')
    expect(t).not.toMatch(/solicitud/i)
  })

  it('con sesión pero sin cuenta: «Continuar» (sin Google) y la línea legal', () => {
    const html = pagina('entrar', { conSesion: true })
    expect(html).toContain('registro__boton--azul')
    expect(html).not.toContain('registro__boton--google')
    expect(texto(html)).toContain('Al continuar, aceptas')
  })

  it('con acceso: «Ya tienes acceso…» e «Ir a NeuroAudio»', () => {
    const t = texto(pagina('vinculado'))
    expect(t).toContain('Ya tienes acceso a los audios de Lucía Pérez.')
    expect(t).toContain('Ir a NeuroAudio')
  })

  it('en pausa: conectado', () => {
    expect(texto(pagina('pausado'))).toContain('Ya estás conectado con Lucía Pérez.')
  })

  it('su correo no está en la lista: sin error, con su correo y cómo conseguir acceso', () => {
    const html = pagina('fueraDeLista', { correo: 'luis@gmail.com' })
    const t = texto(html)
    expect(t).toContain('Tu correo aún no está en la lista de Lucía Pérez.')
    expect(t).toContain('Has entrado con luis@gmail.com. Pídele que lo añada y tendrás acceso al momento.')
    expect(t).toContain('Ir a NeuroAudio')
    expect(html).not.toContain('role="alert"')
  })

  it('su propio enlace', () => {
    const t = texto(pagina('propio'))
    expect(t).toContain('Este es tu enlace de invitación.')
    expect(t).toContain('Ir a tu panel')
  })

  it('enlace cambiado o que no existe (sin datos del profesional)', () => {
    const t = texto(pagina('inactivo', { enlace: null }))
    expect(t).toContain('Este enlace ya no está activo. Pide a tu profesional uno nuevo.')
    expect(t).not.toContain('Lucía')
  })
})

describe('ventana «Invitar oyente»', () => {
  const ENLACE_URL = enlaceInvitacion('lucia-Ab3dE5fG7hJ9kL1mN2pQ')
  const GRUPO = {
    id: 'lucia__grupo__Ab3dE5fG7hJ9kL1mN2pQ',
    profesionalUid: 'lucia',
    nombre: 'Taller de enero',
    descripcion: '',
    color: 'verde' as const,
    creadoEn: null,
    actualizadoEn: null,
  }
  const pintar = (cuantos: number | null, grupos = [GRUPO]) =>
    renderToStaticMarkup(
      <VistaInvitar
        enlace={ENLACE_URL}
        cuantos={cuantos}
        grupos={grupos}
        onAnadir={async () => null}
        onCopiar={() => {}}
        onCambiar={() => {}}
      />,
    )

  it('el campo para añadir un Gmail, la cuenta y el enlace', () => {
    const t = texto(pintar(2))
    expect(t).toContain('Añade el Gmail de cada cliente.')
    expect(t).toContain('Gmail de tu cliente')
    expect(t).toContain('2 de 500')
    expect(t).toContain('Añadir')
    expect(t).toContain(ENLACE_URL)
    expect(t).toContain('Copiar enlace')
    expect(t).toContain('Cambiar enlace')
    expect(t).not.toMatch(/solicitud/i)
  })

  it('«Añadir también a un grupo», solo si tiene grupos', () => {
    expect(texto(pintar(0))).toContain('Añadir también a un grupo (opcional)')
    expect(texto(pintar(0, []))).not.toContain('Añadir también a un grupo')
  })

  it('WhatsApp y Correo con el texto ya escrito', () => {
    const html = pintar(0)
    expect(html).toContain('href="https://wa.me/?text=Hola%2C%20te%20invito')
    expect(html).toContain('href="mailto:?subject=Te%20invito%20a%20NeuroAudio&amp;body=Hola')
  })
})

describe('aviso de acceso', () => {
  it('su foto (o iniciales) y «Ya tienes acceso al contenido de {nombre}»', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <VistaAvisoDeAcceso profesionalUid="lucia" perfil={{ ...perfilVacio(), nombre: 'Lucía Pérez' }} />
      </MemoryRouter>,
    )
    expect(texto(html)).toContain('LP Ya tienes acceso al contenido de Lucía Pérez')
    expect(html).toContain('role="status"')
    expect(html).toContain('aria-label="Cerrar aviso"')
  })

  it('uno detrás de otro, y cada profesional una sola vez en la cola', () => {
    vaciarAvisosDeAcceso()
    expect(avisoDeAccesoActual()).toBeNull()
    avisarNuevosAccesos(['lucia', 'marta'])
    avisarNuevosAccesos(['lucia'])
    expect(avisoDeAccesoActual()).toBe('lucia')
    cerrarAvisoDeAcceso()
    expect(avisoDeAccesoActual()).toBe('marta')
    cerrarAvisoDeAcceso()
    expect(avisoDeAccesoActual()).toBeNull()
  })
})
