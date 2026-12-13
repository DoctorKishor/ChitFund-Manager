import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { registerServiceWorkerWhenReady } from './swRegister.ts';

describe('registerServiceWorkerWhenReady', () => {
  it('registers /sw.js immediately without waiting for load when document.readyState is complete', () => {
    const registeredUrls = [];
    const addedListeners = [];
    const removedListeners = [];

    const cleanup = registerServiceWorkerWhenReady({
      readyState: 'complete',
      addEventListener: (type, listener) => {
        addedListeners.push({ type, listener });
      },
      removeEventListener: (type, listener) => {
        removedListeners.push({ type, listener });
      },
      register: (scriptUrl) => {
        registeredUrls.push(scriptUrl);
      },
    });

    assert.deepEqual(registeredUrls, ['/sw.js']);
    assert.equal(addedListeners.length, 0);
    assert.equal(typeof cleanup, 'function');
    cleanup();
    assert.equal(removedListeners.length, 0);
  });

  it('waits for load event when document.readyState is not complete, registers on load, and cleans up listener', () => {
    const registeredUrls = [];
    const listeners = new Map();
    const removedListeners = [];

    const cleanup = registerServiceWorkerWhenReady({
      readyState: 'interactive',
      addEventListener: (type, listener) => {
        listeners.set(type, listener);
      },
      removeEventListener: (type, listener) => {
        removedListeners.push({ type, listener });
        if (listeners.get(type) === listener) {
          listeners.delete(type);
        }
      },
      register: (scriptUrl) => {
        registeredUrls.push(scriptUrl);
      },
    });

    assert.equal(registeredUrls.length, 0);
    assert.equal(listeners.has('load'), true);

    const loadListener = listeners.get('load');
    loadListener();

    assert.deepEqual(registeredUrls, ['/sw.js']);
    assert.equal(listeners.has('load'), false);
    assert.equal(removedListeners.length, 1);
    assert.equal(removedListeners[0].type, 'load');
    assert.equal(removedListeners[0].listener, loadListener);

    // Calling cleanup after load or before load works cleanly
    cleanup();
  });

  it('removes the load listener on cleanup before load fires without registering', () => {
    const registeredUrls = [];
    const listeners = new Map();
    const removedListeners = [];

    const cleanup = registerServiceWorkerWhenReady({
      readyState: 'loading',
      addEventListener: (type, listener) => {
        listeners.set(type, listener);
      },
      removeEventListener: (type, listener) => {
        removedListeners.push({ type, listener });
        if (listeners.get(type) === listener) {
          listeners.delete(type);
        }
      },
      register: (scriptUrl) => {
        registeredUrls.push(scriptUrl);
      },
    });

    assert.equal(registeredUrls.length, 0);
    assert.equal(listeners.has('load'), true);
    const attachedListener = listeners.get('load');

    cleanup();

    assert.equal(registeredUrls.length, 0);
    assert.equal(listeners.has('load'), false);
    assert.equal(removedListeners.length, 1);
    assert.equal(removedListeners[0].type, 'load');
    assert.equal(removedListeners[0].listener, attachedListener);
  });
});
