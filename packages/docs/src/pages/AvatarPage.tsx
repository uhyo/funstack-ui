import { CodeBlock } from "../components/CodeBlock.js";
import { Example, ExampleSource } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table } from "../components/Tables.js";
import { AvatarPeople } from "../examples/AvatarPeople.js";
import { functionProps, renderProp, stylingProps } from "./shared-props.js";

export function AvatarPage() {
  return (
    <DocPage
      title="Avatar"
      description="A picture of a person or a thing with initials or an icon in its place: the image is in the server HTML, the fallback sits under it, the name is on the Root, and React's commit wait for images under a ViewTransition still applies."
    >
      <p className="page-intro">
        An Avatar is a picture of a person or a thing, with something to show in its place when
        there is no picture or it does not load. The <code>{"<img>"}</code> is in the server HTML,
        with the fallback under it and the name on the Root. The avatar therefore works before
        hydration, without JavaScript, and when the picture fails.
      </p>
      <p>
        It has no action. Its only state is whether the image has loaded, which it shows as{" "}
        <code>data-status</code>.
      </p>

      <Example file="AvatarPeople.tsx" css="avatar.css">
        <AvatarPeople />
      </Example>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { Avatar } from "@funstack/ui/avatar";

<Avatar.Root alt={user.name} className="avatar">           {/* span role="img" aria-label */}
  <Avatar.Image src={user.photoUrl} className="avatar-image" /> {/* img alt="" */}
  <Avatar.Fallback className="avatar-fallback">{initials(user.name)}</Avatar.Fallback>
</Avatar.Root>

// Next to the visible name: decorative.
<a href={\`/users/\${user.id}\`}>
  <Avatar.Root alt="" className="avatar">                    {/* span aria-hidden="true" */}
    <Avatar.Image src={user.photoUrl} />
    <Avatar.Fallback><UserIcon /></Avatar.Fallback>
  </Avatar.Root>
  {user.name}
</a>`}</CodeBlock>
      <Table
        head={["Part", "Element", "Rendered when"]}
        rows={[
          ["`Avatar.Root`", "`span`", "always"],
          [
            "`Avatar.Image`",
            '`img`, `alt=""`',
            "it has a `src` (or `srcSet`) and that source has not failed",
          ],
          ["`Avatar.Fallback`", "`span`", 'the status is not `"loaded"`'],
        ]}
      />
      <p>
        The library ships no CSS. Stack the image over the fallback in one grid cell: see{" "}
        <a href="#recipes">Recipes</a>. While the image loads, both are in the DOM, and the picture
        covers the initials when it arrives.
      </p>

      <h3 id="props">Props</h3>
      <h4>
        <code>Avatar.Root</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "alt",
            type: "string",
            description:
              'Required. The avatar\'s text alternative, as for `<img alt>`: who or what the picture shows, such as "Jane Doe" and not "avatar". The Root is then a `role="img"` with this name. Pass `""` if the avatar is next to text that already says it. The avatar is then `aria-hidden="true"`.',
          },
          ...functionProps(
            "AvatarState",
            "The `Avatar.Image` and `Avatar.Fallback`, or a function of the state.",
          ),
          renderProp("span", "AvatarState"),
        ]}
      />
      <PartFacts
        state={"`AvatarState` is `{ status }`, shared by every part."}
        owned={
          "`role`, `aria-label`, `aria-labelledby` (always absent, also on a `render` element: the one naming route is `alt`), `aria-hidden`, `data-status`."
        }
        note={"The name comes from `alt` alone. Everything else passes through to the `span`."}
      />
      <h4>
        <code>Avatar.Image</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "src",
            type: "string",
            description:
              "The picture. Without `src` and `srcSet`, this part renders nothing and the Fallback is the avatar. When `src` changes, the browser shows the old picture until the new one is available.",
          },
          ...stylingProps("AvatarState"),
          {
            ...renderProp("img", "AvatarState"),
            description:
              "Replace the `<img>` (element form) or take over rendering (function form). It must render an `<img>` and attach the `ref`, because the part listens to its events.",
          },
        ]}
      />
      <PartFacts
        state={"`AvatarState`."}
        owned={'`alt` (always `""`: the Root carries the name), `data-status`.'}
        note={
          "Every other `<img>` prop passes through, such as `srcSet`, `sizes`, `loading` and your own `onError`. An `onLoad` has [a cost with Suspense](#suspense). There are no `children`."
        }
      />
      <h4>
        <code>Avatar.Fallback</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps("AvatarState", "Initials, an icon, or a function of the state."),
          renderProp("span", "AvatarState"),
        ]}
      />
      <PartFacts
        state={"`AvatarState`."}
        owned={"`data-status`."}
        note={'Not rendered once the status is `"loaded"`.'}
      />

      <h4>State</h4>
      <Table
        head={["`status`", "Meaning", "Image", "Fallback"]}
        rows={[
          [
            '`"idle"`',
            "Nothing is known about the image yet. This is the status in the server HTML and until hydration, and always when there is no image or no source.",
            "rendered if it has a source",
            "rendered",
          ],
          [
            '`"loading"`',
            'The image has a source and has not finished loading. This includes a `loading="lazy"` image that is off screen.',
            "rendered",
            "rendered, under it",
          ],
          ['`"loaded"`', "The image is available.", "rendered", "**not rendered**"],
          [
            '`"error"`',
            "The current source failed. It is not tried again. A different `src` renders a new `<img>`.",
            "**not rendered**",
            "rendered",
          ],
        ]}
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          [
            "`data-status`",
            "every part",
            '`"idle"`, `"loading"`, `"loaded"` or `"error"`: the same value as `state.status`.',
          ],
        ]}
      />

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Case", "Rendered", "Announced"]}
        rows={[
          [
            '`alt="Jane Doe"`, any status',
            '`span[role=img][aria-label="Jane Doe"]`',
            '"Jane Doe, image", once',
          ],
          ['`alt=""`, any status', "`span[aria-hidden=true]`", "nothing"],
        ]}
      />
      <ul>
        <li>
          A screen reader announces the name once, whether or not the picture loads. The name is on
          the Root, and everything inside it is hidden from assistive technology.
        </li>
        <li>
          <strong>Do not put anything interactive inside the Root.</strong> Put a link or a button
          around it. A badge that must be announced goes next to it.
        </li>
        <li>Not focusable, no keyboard interaction.</li>
        <li>Initials are text, so give them enough contrast.</li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={
          "None, and there is no `transition` prop, because the status changes in an urgent update. Animate the picture with CSS, as in the fade-in recipe below. A `<ViewTransition>` of your own around the avatar animates its mount."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "None. The avatar has no action. An action that is pending elsewhere in the app does not delay the change from the initials to the picture."
        }
      />

      <BehaviourSection
        id="suspense"
        summary={
          "The avatar does not suspend. React itself can wait for the image: when an `<img>` is inserted in a transition under a `<ViewTransition>`, React holds the commit until the image is ready or a short timeout has passed. This works with `Avatar.Image`:"
        }
      >
        <CodeBlock>{`// The card is revealed with the picture in place, or after the timeout with the initials.
<ViewTransition>
  <Suspense fallback={<ProfileSkeleton />}>
    <Profile />   {/* suspends on data, renders <Avatar.Root> */}
  </Suspense>
</ViewTransition>`}</CodeBlock>
        <ul>
          <li>
            React does not wait for an image that has an <code>onLoad</code> prop or{" "}
            <code>{'loading="lazy"'}</code>. Pass one of these to an <code>Avatar.Image</code> that
            should not hold the commit.
          </li>
          <li>
            If the picture arrives in time, the fallback is never shown. After the timeout, the
            avatar appears with the initials.
          </li>
          <li>
            A part of the library with a <code>transition</code> prop, such as a{" "}
            <code>Tabs.Panel</code>, renders a <code>{"<ViewTransition>"}</code>. A switch to such a
            panel therefore waits for its avatars, with <code>data-pending</code> on the tab. The
            timeout is one for all images together.
          </li>
        </ul>
      </BehaviourSection>

      <BehaviourSection
        id="browser-owned-state"
        summary={
          "The browser owns the load state of the image, and the avatar shows it as `data-status`. An image that finished loading before hydration has the right status as soon as the avatar hydrates."
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          "The server HTML has the name, the image and the fallback, so the browser starts to load the image at once. Without JavaScript, the picture covers the initials when it arrives. If it fails, the initials stay."
        }
      >
        <p>
          Without JavaScript, the status stays <code>{'"idle"'}</code>. Use{" "}
          <code>@media (scripting: enabled)</code> for a style that depends on another status.
        </p>
      </BehaviourSection>

      <h3 id="recipes">Recipes</h3>
      <h4>CSS</h4>
      <p>One grid cell, the image above the fallback:</p>
      <CodeBlock language="css">{`.avatar { display: inline-grid; inline-size: 2.5rem; aspect-ratio: 1; border-radius: 50%; overflow: clip; }
.avatar > * { grid-area: 1 / 1; }
.avatar-image { inline-size: 100%; block-size: 100%; object-fit: cover; }
.avatar-fallback { display: grid; place-items: center; background: var(--avatar-bg); }`}</CodeBlock>
      <h4>No flash of initials during a fast load</h4>
      <p>
        <code>:has(img)</code> matches only while a picture may still arrive, because the part
        removes the <code>{"<img>"}</code> when it fails. The delay below therefore applies only
        then, and works before hydration:
      </p>
      <CodeBlock language="css">{`.avatar:has(img) .avatar-fallback { animation: avatar-fallback-in 1ms 400ms backwards; }
@keyframes avatar-fallback-in { from { opacity: 0; } }`}</CodeBlock>
      <h4>Fading the picture in</h4>
      <CodeBlock language="css">{`@media (scripting: enabled) {
  .avatar-image { transition: opacity 150ms; }
  .avatar-image[data-status="loading"] { opacity: 0; }
}`}</CodeBlock>
      <p>
        Use this only for an avatar whose picture does not change. The CSS cannot tell a first load
        from a change, so a new <code>src</code> would fade the old picture out and show the
        initials until the new one arrives. If the picture can change, give the Root a key, as in
        the example above: <code>{"<Avatar.Root key={src} …>"}</code>. Each picture is then a new
        avatar that fades in.
      </p>
      <p>
        A transparent picture, such as a PNG logo, lets the initials show through until hydration
        removes the fallback. Give <code>.avatar-image</code> a <code>background</code>. In
        Tailwind, use <code>data-[status=loading]:opacity-0</code> and <code>has-[img]:…</code>.
      </p>
      <ExampleSource file="avatar.css" />

      <h3 id="browser-notes">Browser notes</h3>
      <ul>
        <li>
          Chromium and Firefox give an SVG with no width, height or <code>viewBox</code> the default
          object size (300 × 150) as its natural size; it reports <code>"loaded"</code> like any
          other picture.
        </li>
      </ul>
      <h4>Not in this version</h4>
      <ul>
        <li>
          A group of overlapping avatars ("+3"). Use your own CSS, with negative margins in a flex
          row.
        </li>
        <li>A part for a presence or status badge. Put your own element next to the Root.</li>
        <li>Initials or a colour derived from a name.</li>
        <li>
          A second try for a source that failed, and an <code>onStatusChange</code> handler. The
          status is in every function prop, and your own <code>onError</code> works.
        </li>
      </ul>
    </DocPage>
  );
}
