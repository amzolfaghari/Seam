//! Safe GTK3 (`gtk 0.19`) bindings to `libgtk-layer-shell` (`gtk-layer-shell-0`).
//!
//! The upstream `gtk-layer-shell` 0.8 crate targets `gtk 0.18`, which conflicts
//! with Tauri v2's `gtk-sys 0.19` (`links = "gtk-3"`). Linking directly against
//! `libgtk-layer-shell` gives us zero-conflict support with Tauri v2's native
//! `gtk::ApplicationWindow`.

use gtk::glib::translate::ToGlibPtr;
use gtk::prelude::IsA;
use std::ffi::{c_char, c_int, CString};

#[repr(C)]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[allow(dead_code)]
pub enum Layer {
    Background = 0,
    Bottom = 1,
    Top = 2,
    Overlay = 3,
}

#[repr(C)]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Edge {
    Left = 0,
    Right = 1,
    Top = 2,
    Bottom = 3,
}

#[repr(C)]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[allow(dead_code)]
pub enum KeyboardMode {
    None = 0,
    Exclusive = 1,
    OnDemand = 2,
}

#[link(name = "gtk-layer-shell")]
extern "C" {
    fn gtk_layer_is_supported() -> c_int;
    fn gtk_layer_init_for_window(window: *mut gtk::ffi::GtkWindow);
    fn gtk_layer_set_namespace(window: *mut gtk::ffi::GtkWindow, name_space: *const c_char);
    fn gtk_layer_set_layer(window: *mut gtk::ffi::GtkWindow, layer: c_int);
    fn gtk_layer_set_monitor(
        window: *mut gtk::ffi::GtkWindow,
        monitor: *mut gtk::gdk::ffi::GdkMonitor,
    );
    fn gtk_layer_set_anchor(
        window: *mut gtk::ffi::GtkWindow,
        edge: c_int,
        anchor_to_edge: c_int,
    );
    fn gtk_layer_set_margin(window: *mut gtk::ffi::GtkWindow, edge: c_int, margin_size: c_int);
    fn gtk_layer_set_exclusive_zone(window: *mut gtk::ffi::GtkWindow, exclusive_zone: c_int);
    fn gtk_layer_set_keyboard_mode(window: *mut gtk::ffi::GtkWindow, mode: c_int);
}

pub fn is_supported() -> bool {
    unsafe { gtk_layer_is_supported() != 0 }
}

pub fn init_for_window<W: IsA<gtk::Window>>(window: &W) {
    unsafe {
        gtk_layer_init_for_window(window.as_ref().to_glib_none().0);
    }
}

pub fn set_namespace<W: IsA<gtk::Window>>(window: &W, namespace: &str) {
    if let Ok(c_ns) = CString::new(namespace) {
        unsafe {
            gtk_layer_set_namespace(window.as_ref().to_glib_none().0, c_ns.as_ptr());
        }
    }
}

pub fn set_layer<W: IsA<gtk::Window>>(window: &W, layer: Layer) {
    unsafe {
        gtk_layer_set_layer(window.as_ref().to_glib_none().0, layer as c_int);
    }
}

pub fn set_monitor<W: IsA<gtk::Window>>(window: &W, monitor: Option<&gtk::gdk::Monitor>) {
    let mon_ptr = monitor
        .map(|m| m.to_glib_none().0)
        .unwrap_or(std::ptr::null_mut());
    unsafe {
        gtk_layer_set_monitor(window.as_ref().to_glib_none().0, mon_ptr);
    }
}

pub fn set_anchor<W: IsA<gtk::Window>>(window: &W, edge: Edge, anchor: bool) {
    unsafe {
        gtk_layer_set_anchor(
            window.as_ref().to_glib_none().0,
            edge as c_int,
            c_int::from(anchor),
        );
    }
}

pub fn set_margin<W: IsA<gtk::Window>>(window: &W, edge: Edge, margin: i32) {
    unsafe {
        gtk_layer_set_margin(window.as_ref().to_glib_none().0, edge as c_int, margin);
    }
}

pub fn set_exclusive_zone<W: IsA<gtk::Window>>(window: &W, zone: i32) {
    unsafe {
        gtk_layer_set_exclusive_zone(window.as_ref().to_glib_none().0, zone);
    }
}

pub fn set_keyboard_mode<W: IsA<gtk::Window>>(window: &W, mode: KeyboardMode) {
    unsafe {
        gtk_layer_set_keyboard_mode(window.as_ref().to_glib_none().0, mode as c_int);
    }
}
