export const GNOME_EXTENSION_UUID = 'my-activity@local';

export const GNOME_EXTENSION_METADATA = JSON.stringify(
  {
    uuid: GNOME_EXTENSION_UUID,
    name: 'My Activity Focused Window',
    description: 'Exposes the focused window over D-Bus for the My Activity tracker.',
    'shell-version': ['45', '46', '47', '48', '49', '50'],
    version: 1,
  },
  null,
  2,
);

export const GNOME_EXTENSION_JS = `import Gio from 'gi://Gio';
import Shell from 'gi://Shell';
import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';

const IFACE_XML = \`
<node>
  <interface name="org.myactivity.FocusedWindow">
    <method name="Get">
      <arg type="s" direction="out" name="data"/>
    </method>
  </interface>
</node>\`;

export default class MyActivityFocusedWindowExtension extends Extension {
  enable() {
    this._dbus = Gio.DBusExportedObject.wrapJSObject(IFACE_XML, this);
    this._dbus.export(Gio.DBus.session, '/org/myactivity/FocusedWindow');
  }

  disable() {
    if (this._dbus) {
      this._dbus.unexport();
      this._dbus = null;
    }
  }

  Get() {
    const win = global.display.focus_window;
    if (!win) return '{}';
    let wmClass = '';
    try {
      wmClass = win.get_wm_class() || win.get_wm_class_instance() || '';
    } catch {
      wmClass = '';
    }
    let appId = '';
    try {
      appId = win.get_gtk_application_id() || win.get_sandboxed_app_id() || '';
    } catch {
      appId = '';
    }
    if (!appId) {
      try {
        const app = Shell.WindowTracker.get_default().get_window_app(win);
        if (app) appId = app.get_id() || '';
      } catch {
        appId = '';
      }
    }
    return JSON.stringify({
      title: win.get_title() || '',
      wm_class: wmClass,
      wm_class_instance: wmClass,
      app_id: appId,
      pid: win.get_pid() || 0,
    });
  }
}
`;
