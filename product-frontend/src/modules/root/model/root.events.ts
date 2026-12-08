/**
 * Nombre del evento que abre el modal "Crear usuario" del panel ROOT.
 *
 * La sidebar vive en el módulo manager y el modal en el listado de usuarios:
 * se comunican con un `CustomEvent` en `window` para no acoplar módulos.
 */
export const ROOT_OPEN_CREATE_USER_EVENT = 'root:open-create-user';
