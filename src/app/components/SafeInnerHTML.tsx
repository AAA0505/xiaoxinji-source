import React, { useRef, useEffect, useCallback, useLayoutEffect } from "react";

/**
 * SafeInnerHTML — renders raw HTML without dangerouslySetInnerHTML.
 *
 * Why: React's reconciler tracks all children of a DOM node. When a node's
 * innerHTML is set via dangerouslySetInnerHTML, React doesn't know about the
 * resulting child nodes. On re-render, if React tries to remove or replace
 * children it didn't create, it throws:
 *   "Failed to execute 'removeChild' on 'Node': The node to be removed
 *    is not a child of this node."
 *
 * This component avoids the issue by:
 * 1. Rendering an empty wrapper <div> that React owns.
 * 2. Inside that wrapper, creating a second "container" div via ref that
 *    lives entirely outside React's reconciliation tree.
 * 3. On content change, we set innerHTML on the container — React never
 *    sees or tries to reconcile any of the inner children.
 * 4. On unmount, we remove all children from the wrapper before React
 *    tries to clean up, preventing orphan-node removeChild errors.
 */
export const SafeInnerHTML: React.FC<{
  html: string;
  className?: string;
  style?: React.CSSProperties;
}> = ({ html, className, style }) => {
  // We keep a SEPARATE stable ref for the DOM node that is NOT cleared by
  // the callback-ref-null pass.  This way the cleanup effect always has
  // access to the real DOM node even after React nulls the callback ref.
  const stableNodeRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Callback ref: create a permanent container div inside the wrapper.
  // React only knows about the empty wrapper; the container is invisible
  // to React's reconciler.
  const setWrapperRef = useCallback((node: HTMLDivElement | null) => {
    if (node && !containerRef.current) {
      const container = document.createElement("div");
      // The container inherits layout from the wrapper, no extra styling needed
      container.style.display = "contents";
      node.appendChild(container);
      containerRef.current = container;
    }
    // Always remember the latest node (including null on unmount) but also
    // keep stableNodeRef pointing at the real DOM node until cleanup runs.
    if (node) {
      stableNodeRef.current = node;
    }
    // Note: we intentionally do NOT set stableNodeRef to null when node is
    // null — the cleanup layout effect below handles that.
  }, []);

  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.innerHTML = html;
    }
  }, [html]);

  // Cleanup: remove all non-React children from the wrapper BEFORE React
  // tries to mutate the DOM tree.  useLayoutEffect cleanup runs
  // synchronously before React removes the element, preventing the
  // "removeChild" error.
  useLayoutEffect(() => {
    return () => {
      const wrapper = stableNodeRef.current;
      if (wrapper) {
        // Wipe all children so React finds an empty node when it removes it.
        while (wrapper.firstChild) {
          wrapper.removeChild(wrapper.firstChild);
        }
      }
      containerRef.current = null;
      stableNodeRef.current = null;
    };
  }, []);

  // Render an empty div — React owns this node, but NOT its children.
  return <div ref={setWrapperRef} className={className} style={style} />;
};
