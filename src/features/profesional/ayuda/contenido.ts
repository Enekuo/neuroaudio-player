/**
 * Textos de la ayuda del panel profesional: una entrada por cada página del
 * menú izquierdo, con la misma clave que su ruta («dashboard» para la
 * portada; el resto, el segmento de /profesional/{clave}).
 *
 * Todo es texto plano: se pinta tal cual, nunca se interpreta como HTML.
 * Cada sección lleva, en este orden y todo opcional (pero al menos una
 * cosa): `texto` (párrafos), `pasos` (lista numerada) y `nota` (nota final).
 */

export type SeccionAyuda = {
  titulo: string
  /** Uno o varios párrafos. */
  texto?: string[]
  /** Pasos numerados. */
  pasos?: string[]
  /** Nota final, después del texto y los pasos. */
  nota?: string
}

export type AyudaPagina = {
  titulo: string
  /** Una o dos frases que resumen la página. */
  introduccion: string
  secciones: SeccionAyuda[]
}

export const AYUDA: Record<string, AyudaPagina> = {
  dashboard: {
    titulo: 'Dashboard',
    introduccion:
      'El Dashboard es tu página de inicio. Te enseña de un vistazo lo que tienes publicado y te da accesos directos a lo que más se usa.',
    secciones: [
      {
        titulo: 'Qué significan los números',
        texto: [
          '«Audios publicados»: los audios generales y los hechos para una persona que tienes publicados. No cuenta los borradores ni los audios de Biblioteca.',
          '«Oyentes»: las personas con el vínculo activo. Las que están en pausa no cuentan.',
          '«Programas»: tus programas publicados.',
          'Debajo de cada número hay un enlace para ir a su página.',
        ],
      },
      {
        titulo: 'Accesos rápidos',
        texto: [
          '«Subir un audio» te lleva a Biblioteca y abre la ventana para subirlo.',
          '«Crear un programa» abre la ventana de nuevo programa.',
        ],
      },
      {
        titulo: 'Primeros pasos',
        texto: [
          'Es una lista de cuatro tareas para empezar: completar tu perfil, subir tu primer audio, tener tu primer oyente y crear tu primer programa.',
          'Las casillas se marcan solas cuando haces cada cosa. Cuando están las cuatro, la lista desaparece.',
        ],
      },
      {
        titulo: 'Por qué a veces no coinciden',
        texto: [
          '«Primeros pasos» cuenta también los borradores y los audios de Biblioteca. El «Resumen» solo cuenta lo publicado. Por eso puedes tener hecho el paso «Sube tu primer audio» y ver un 0 en «Audios publicados».',
        ],
      },
    ],
  },

  perfil: {
    titulo: 'Perfil',
    introduccion:
      'Tu perfil es tu página de presentación. Solo la ven las personas vinculadas contigo: en su inicio ven tu foto, tu nombre y tu frase, y al abrir tu perfil ven todo lo demás.',
    secciones: [
      {
        titulo: 'Cómo cambiar tu perfil',
        pasos: [
          'Pulsa «Editar perfil».',
          'Cambia lo que quieras.',
          'Pulsa «Guardar cambios».',
        ],
        nota: 'Tus oyentes no ven ningún cambio hasta que guardas. Si sales sin guardar, los cambios se pierden.',
      },
      {
        titulo: 'Cabecera',
        texto: [
          'Es lo primero que ven de ti: tu nombre, una frase corta (hasta 160 caracteres) y el texto «A qué me dedico».',
          'En Instagram, YouTube y TikTok, escribe solo tu nombre de usuario. En la web, escribe el enlace completo.',
        ],
      },
      {
        titulo: 'Fotos',
        texto: [
          'Puedes tener hasta 9 fotos: la principal y 8 más. Deben ser JPG, PNG o WebP, de hasta 5 MB cada una.',
          'La foto principal es la que ven tus oyentes junto a tus audios, recortada en círculo. La primera foto que subes pasa a ser la principal. Para cambiarla, pulsa la estrella «Usar como principal» en otra foto. Con «Ajustar encuadre» puedes recolocarla dentro del círculo.',
          'Si no tienes foto principal, tus oyentes ven tus iniciales.',
        ],
      },
      {
        titulo: 'Secciones',
        texto: [
          'Son las páginas de tu perfil, para contar lo que quieras. Puedes empezar con una plantilla («Acerca de mí», «Cómo trabajo», «Formación», «Preguntas frecuentes», «Otros servicios») o con «Sección en blanco».',
          'Cada sección se puede subir, bajar, ocultar a tus oyentes o borrar. Puedes tener hasta 30.',
        ],
      },
      {
        titulo: 'Para tus oyentes',
        texto: [
          '«Mensaje de bienvenida»: lo ve cada oyente la primera vez que entra.',
          '«Cuándo suelo responder»: se muestra en tu perfil, para que sepan qué esperar.',
        ],
      },
      {
        titulo: 'Ver cómo queda',
        texto: [
          'Pulsa «Vista previa: así te ve un oyente». Verás tu perfil tal como lo ven ellos, en su inicio y al abrirlo. Si estás editando, incluye los cambios que aún no has guardado.',
        ],
      },
    ],
  },

  oyentes: {
    titulo: 'Oyentes',
    introduccion:
      'Aquí ves tu lista de Gmails y tus grupos. Mientras su vínculo esté activo, cada persona escucha tus audios generales, lo de sus grupos y todo lo que le envíes.',
    secciones: [
      {
        titulo: 'Invitar a alguien',
        pasos: [
          'Pulsa «Invitar oyente».',
          'Escribe su Gmail y pulsa «Añadir». Si quieres, elige también un grupo.',
          'Compártele tu enlace con «Copiar enlace», WhatsApp o Correo.',
        ],
        nota: 'Cuando entre en NeuroAudio con ese Gmail, por tu enlace o directamente, tendrá acceso a tu contenido al momento. El botón del enlace de la barra derecha abre esta misma ventana.',
      },
      {
        titulo: 'La lista',
        texto: [
          'En la pestaña «Oyentes» está cada Gmail de tu lista con su estado («Ha entrado», «Aún no ha entrado» o «En pausa»), sus grupos, la fecha y cuántos audios de Biblioteca tiene.',
          'Puedes buscar por nombre o correo y filtrar por estado. Pulsa una fila para abrir la ficha de esa persona, o los tres puntos para ver su ficha, cambiar sus grupos, pausarla o quitarla de la lista.',
        ],
      },
      {
        titulo: 'Qué puede ver cada persona',
        texto: [
          'En la ficha, «Qué puede ver» lo separa en tres partes: lo que es para todos, lo de sus grupos y lo que es solo para esa persona. Solo cuenta lo publicado.',
        ],
      },
      {
        titulo: 'Pausar y reanudar',
        texto: [
          'En la ficha, «Pausar» hace que esa persona deje de ver todos tus audios y programas. No se borra nada.',
          '«Reanudar» le devuelve el acceso a todo, con su progreso tal como estaba.',
        ],
      },
      {
        titulo: 'Quitar de la lista',
        texto: [
          'Deja de tener acceso a tu contenido al momento y sigue en NeuroAudio como oyente. No se borra nada de lo suyo: si vuelves a añadir su Gmail, lo recupera al entrar.',
        ],
      },
      {
        titulo: 'Grupos',
        texto: [
          'Un grupo reúne a varias personas para darles las mismas listas o programas. Créalo en la pestaña «Grupos» con un nombre, una descripción si quieres y un color. Puedes tener hasta 30.',
          'Para meter a alguien, abre el grupo y pulsa «Añadir personas», o usa «Cambiar grupos» en su menú. Una persona puede estar en 10 grupos como mucho.',
          'Lo que es para todos lo ven todos, estén o no en un grupo. Tus oyentes no ven los grupos ni quién más está en ellos.',
          'Eliminar un grupo no borra a las personas ni las listas: solo dejan de estar en él.',
        ],
      },
      {
        titulo: 'Enviarle audios de Biblioteca',
        pasos: [
          'Abre la ficha de la persona.',
          'Pulsa «Enviar audio»: se abre su tarjeta en Audios › «Para una persona».',
          'Pulsa «Añadir desde Biblioteca», marca los audios (hasta 20 de una vez), escribe una nota si quieres y pulsa «Enviar».',
        ],
        nota: 'Los recibe en su sección «Para ti». Con «Cambiar por…» sustituyes un audio por otro, y con «Retirar» se lo quitas.',
      },
      {
        titulo: 'Crear un audio solo para esa persona',
        texto: [
          'En la ficha, pulsa «Crear audio para esta persona»: se abre su tarjeta en «Para una persona», donde lo subes con «Subir audio». Ese audio solo lo escucha ella.',
        ],
      },
      {
        titulo: 'Nota privada',
        texto: [
          'Sirve para apuntar lo que quieras recordar de esa persona. Solo la ves tú: ella no puede leerla. Escribe y pulsa «Guardar nota».',
        ],
      },
    ],
  },

  'mis-audios': {
    titulo: 'Biblioteca',
    introduccion:
      'La Biblioteca es tu almacén privado de audios. Aquí se guarda todo lo que subes, también lo que subes en Audios. Desde la Biblioteca no se envía nada a nadie.',
    secciones: [
      {
        titulo: 'Subir un audio',
        pasos: [
          'Pulsa «Subir audio».',
          'Arrastra el archivo o pulsa para elegirlo. Vale MP3, M4A o WAV, de hasta 100 MB.',
          'Ponle un título. Si quieres, añade descripción, etiquetas e imagen.',
          'Pulsa «Guardar en Biblioteca».',
        ],
      },
      {
        titulo: 'Etiquetas',
        texto: [
          'Son palabras cortas para ordenar tus audios por tema, como «sueño» o «calma». Puedes poner hasta 5 por audio. Te sirven para encontrarlos con el buscador y el filtro. Tus oyentes no las ven.',
        ],
      },
      {
        titulo: 'Dónde más puedes usar estos audios',
        texto: [
          'Los programas se montan con audios de Biblioteca.',
          'También puedes publicar un audio de Biblioteca para todos tus oyentes: en la página Audios, pulsa «Añadir desde Biblioteca». No hace falta subirlo otra vez.',
        ],
      },
      {
        titulo: 'Borrar un audio',
        texto: [
          'Al borrar un audio de Biblioteca, se lo quitas a todas las personas que lo tienen. También desaparece de Audios, de tus listas y de tus programas. No se puede deshacer.',
        ],
      },
      {
        titulo: 'Límite',
        texto: [
          'Caben 500 audios. Si la Biblioteca está llena, borra alguno para subir otro.',
        ],
      },
    ],
  },

  audios: {
    titulo: 'Audios',
    introduccion:
      'Aquí están los audios que publicas. Hay dos tipos, cada uno en su pestaña: «Audios generales», que escuchan todos tus oyentes, y «Para una persona», que solo escucha la persona que elijas.',
    secciones: [
      {
        titulo: '¿Audios o Biblioteca?',
        texto: [
          'En Audios se publica: lo que publicas aquí lo ven tus oyentes directamente.',
          'En Biblioteca se guarda en privado, y tú decides a quién se lo envías.',
        ],
      },
      {
        titulo: 'Subir un audio general',
        pasos: [
          'En la pestaña «Audios generales», pulsa «Subir audio».',
          'Arrastra el archivo o pulsa para elegirlo. Vale MP3, M4A o WAV, de hasta 100 MB.',
          'Ponle un título. Si quieres, añade descripción e imagen.',
          'Pulsa «Publicar», o «Guardar borrador» si aún no quieres que se vea.',
        ],
      },
      {
        titulo: 'Borrador y publicado',
        texto: [
          'Un borrador solo lo ves tú. Un audio publicado lo ven tus oyentes con el vínculo activo.',
          'Puedes cambiarlo cuando quieras desde el menú del audio, con «Publicar» o «Despublicar».',
        ],
      },
      {
        titulo: 'Cambiar el orden',
        texto: [
          'En el menú de cada audio, «Subir» y «Bajar» lo mueven en la lista. Tus oyentes los ven en ese mismo orden.',
          'Si tienes puesta una búsqueda o un filtro, quítalos para poder ordenar.',
        ],
      },
      {
        titulo: 'Añadir desde Biblioteca',
        texto: [
          '«Añadir desde Biblioteca» publica aquí audios que ya tienes en tu Biblioteca, sin volver a subirlos.',
          'Es el mismo audio en los dos sitios: si cambias el título, la descripción o la imagen, cambia en ambos.',
          '«Quitar de Audios» lo quita de aquí, pero sigue en tu Biblioteca.',
        ],
      },
      {
        titulo: 'Audios para una persona',
        pasos: [
          'Abre la pestaña «Para una persona»: hay una tarjeta por cada persona, con cuántos audios tiene y cuándo recibió el último.',
          'Entra en su tarjeta.',
          'Pulsa «Añadir desde Biblioteca» para elegir audios que ya tienes, o «Subir audio» para uno nuevo.',
          'Si quieres, escribe una nota para esa persona y pulsa «Enviar».',
        ],
        nota: 'Solo esa persona lo escucha, y nunca va a listas ni programas. Lo que subes aquí se guarda también en tu Biblioteca como «Hecho para» esa persona. La nota la puedes cambiar después con «Editar nota». Necesitas que su vínculo esté activo.',
      },
      {
        titulo: 'Personas inactivas',
        texto: [
          'Al final de «Para una persona» están las personas que quitaste de tu lista. No tienen acceso a nada, pero sus audios se guardan.',
          '«Volver a añadir» pone otra vez su Gmail en tu lista: al entrar, recupera todo lo suyo. «Eliminar sus audios» lo borra todo (sus audios, sus notas y su registro) y no se puede deshacer.',
        ],
      },
      {
        titulo: 'Listas y programas de un audio general',
        texto: [
          'En el menú de cada audio general, «Listas y programas…» te dice en cuáles está y te deja añadirlo a una lista o quitarlo.',
          'Un audio general lo escuchan todos tus oyentes. Para darle algo solo a un grupo, usa en su lista audios de tu Biblioteca que no estén en Audios.',
        ],
      },
      {
        titulo: 'Contenido de salud',
        texto: [
          'Marca «Contiene contenido de salud» si el audio habla de diagnósticos, tratamientos o medicación. Tus oyentes verán un aviso junto al audio.',
        ],
      },
      {
        titulo: 'Editar un audio',
        texto: [
          'Puedes cambiar el título, la descripción y la imagen. El archivo de sonido no se puede cambiar: para eso, borra el audio y sube otro.',
        ],
      },
    ],
  },

  listas: {
    titulo: 'Listas y programas',
    introduccion:
      'Son dos formas de agrupar tus audios. Una lista reúne audios para escucharlos libremente. Un programa los ordena en pasos, para seguirlos uno a uno.',
    secciones: [
      {
        titulo: '¿Lista o programa?',
        texto: [
          'Una lista es una colección por tema. Se hace con audios de tu Biblioteca.',
          'Un programa es un recorrido con pasos y un ritmo. Se hace con audios de tu Biblioteca, y cada persona lleva su propio progreso.',
        ],
      },
      {
        titulo: 'Crear una lista',
        pasos: [
          'En la pestaña «Listas», pulsa «Nueva lista».',
          'Elige «Empezar desde una lista ya hecha», con el nombre y la imagen de NeuroAudio, o «Crear desde cero».',
          'Pulsa «Añadir audios» y marca los que quieras.',
          'En «¿Para quién es?», elige «Todos mis oyentes» o «Solo algunos».',
          'Pulsa «Publicar», o «Guardar borrador» si aún no quieres que se vea.',
        ],
        nota: 'Una lista admite hasta 100 audios, y puedes tener hasta 30 listas propias. Los audios generales que ya estaban en una lista siguen en ella, pero esos los oyen todos tus oyentes.',
      },
      {
        titulo: 'Crear un programa',
        pasos: [
          'En la pestaña «Programas», pulsa «Nuevo programa».',
          'Ponle un nombre y, si quieres, una descripción.',
          'Elige cómo se abre y el ritmo recomendado.',
          'Pulsa «Añadir audio de Biblioteca». Cada audio es un paso, hasta 50.',
          'En «¿Para quién es?», elige «Todos mis oyentes» o «Solo algunos».',
          'Pulsa «Crear en borrador».',
          'Abre el programa y pulsa «Publicar».',
        ],
        nota: 'Un programa nuevo siempre se crea en borrador. Nadie lo ve hasta que lo publicas.',
      },
      {
        titulo: 'Cómo se abre un programa',
        texto: [
          '«Libre»: todos los pasos están abiertos desde el principio.',
          '«En orden»: el siguiente paso se abre al completar el anterior.',
          '«Por calendario»: se abre un paso según el ritmo, contando desde el día en que cada persona recibe el programa.',
        ],
      },
      {
        titulo: 'Para quién es una lista o un programa',
        texto: [
          '«Todos mis oyentes»: lo ven todos tus oyentes con el vínculo activo, también los que lleguen después. En un programa, cada uno empieza desde el paso 1.',
          '«Solo algunos»: lo ven las personas de los grupos que elijas y las que añadas una a una. Sin ningún grupo ni persona queda «Sin asignar»: solo lo ves tú.',
          'Lo puedes cambiar cuando quieras: en el editor de la lista o con «Cambiar para quién es» en la página del programa. También desde la página de un grupo, con «Añadir listas y programas»: es lo mismo.',
          'Cada tarjeta lleva su etiqueta «Para quién», y puedes filtrar por ella.',
        ],
      },
      {
        titulo: 'El progreso de cada persona',
        texto: [
          'Cada persona tiene su propio progreso. Se conserva aunque pases el programa a borrador, o aunque se lo quites y se lo vuelvas a dar.',
        ],
      },
      {
        titulo: 'Pasar a borrador o borrar',
        texto: [
          '«Pasar a borrador» lo esconde a tus oyentes hasta que lo vuelvas a publicar. Su progreso se conserva.',
          '«Borrar» lo elimina para todos y no se puede deshacer.',
        ],
      },
    ],
  },

  mensajes: {
    titulo: 'Mensajes',
    introduccion: 'Esta página estará disponible próximamente.',
    secciones: [],
  },

  estadisticas: {
    titulo: 'Estadísticas',
    introduccion: 'Esta página estará disponible próximamente.',
    secciones: [],
  },

  ajustes: {
    titulo: 'Ajustes',
    introduccion:
      'Aquí están los ajustes de tu cuenta y de la aplicación, en cuatro apartados: «General», «Cuenta», «Privacidad» y «Plan y uso».',
    secciones: [
      {
        titulo: 'General',
        texto: [
          '«¿Cómo quieres que te llamemos?» es el nombre con el que te saluda la aplicación. No es el nombre de tu Perfil, que es el que ven tus oyentes.',
          '«Reducir animaciones» quita los movimientos de la aplicación en este dispositivo.',
          'Para cambiar entre modo claro y oscuro, usa el botón de la luna o el sol de la barra de la derecha.',
        ],
      },
      {
        titulo: 'Cuenta',
        texto: [
          'Tu nombre y tu correo vienen de tu cuenta de Google y no se cambian aquí.',
          '«Cerrar sesión» te saca de la aplicación en este dispositivo.',
          '«Eliminar cuenta» todavía no está disponible desde aquí. Si quieres eliminar tu cuenta, escríbenos a olondoweb@gmail.com.',
        ],
      },
      {
        titulo: 'Privacidad',
        texto: [
          'Los documentos legales de NeuroAudio (términos, política de privacidad y política de cookies) están en la web de NeuroAudio, al pie de la página.',
        ],
      },
      {
        titulo: 'Plan y uso',
        texto: [
          'Tu plan actual es «Free», gratuito. La gestión de planes y la facturación estarán disponibles próximamente.',
          'En «Uso» ves cuántos audios tienes guardados, cuántas listas has creado y cuánto espacio ocupan tus audios.',
        ],
      },
    ],
  },
}
